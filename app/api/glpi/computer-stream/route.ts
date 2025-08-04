import type { NextRequest } from "next/server"

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url)
    const batchSize = parseInt(searchParams.get("batchSize") || "3") // Plus petit batch pour plus de stabilité

    const { NEXT_PUBLIC_GLPI_URL, NEXT_PUBLIC_GLPI_APP_TOKEN, NEXT_PUBLIC_GLPI_USER_TOKEN } = process.env

    if (!NEXT_PUBLIC_GLPI_URL || !NEXT_PUBLIC_GLPI_APP_TOKEN || !NEXT_PUBLIC_GLPI_USER_TOKEN) {
        return new Response("Variables d'environnement manquantes", { status: 500 })
    }

    // 🚀 STREAMING avec Server-Sent Events
    const stream = new ReadableStream({
        async start(controller) {
            const encoder = new TextEncoder()
            const sendData = (data: any) => {
                const chunk = encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
                controller.enqueue(chunk)
            }

            let sessionToken: string | null = null

            // 🔧 FONCTION POUR RÉCUPÉRER TOUS LES COMPOSANTS AVEC DÉTAILS COMPLETS
            async function getFullComponentsDetails(computerId: number) {
                const componentsData: Record<string, any[]> = {}
                console.log(`🔍 Début récupération complète composants pour PC ${computerId}`)

                // Liste des endpoints à récupérer avec leurs détails associés
                const componentEndpoints = [
                    {
                        key: 'processor',
                        endpoint: `Computer/${computerId}/Item_DeviceProcessor`,
                        detailsEndpoint: (id: number) => `DeviceProcessor/${id}`
                    },
                    {
                        key: 'memory',
                        endpoint: `Computer/${computerId}/Item_DeviceMemory`,
                        detailsEndpoint: (id: number) => `DeviceMemory/${id}`
                    },
                    {
                        key: 'harddrive',
                        endpoint: `Computer/${computerId}/Item_DeviceHardDrive`,
                        detailsEndpoint: (id: number) => `DeviceHardDrive/${id}`
                    },
                    {
                        key: 'networkcard',
                        endpoint: `Computer/${computerId}/Item_DeviceNetworkCard`,
                        detailsEndpoint: (id: number) => `DeviceNetworkCard/${id}`
                    },
                    {
                        key: 'graphiccard',
                        endpoint: `Computer/${computerId}/Item_DeviceGraphicCard`,
                        detailsEndpoint: (id: number) => `DeviceGraphicCard/${id}`
                    },
                    {
                        key: 'soundcard',
                        endpoint: `Computer/${computerId}/Item_DeviceSoundCard`,
                        detailsEndpoint: (id: number) => `DeviceSoundCard/${id}`
                    },
                    {
                        key: 'battery',
                        endpoint: `Computer/${computerId}/Item_DeviceBattery`,
                        detailsEndpoint: (id: number) => `DeviceBattery/${id}`
                    },
                    {
                        key: 'firmware',
                        endpoint: `Computer/${computerId}/Item_DeviceFirmware`,
                        detailsEndpoint: (id: number) => `DeviceFirmware/${id}`
                    },
                    {
                        key: 'control',
                        endpoint: `Computer/${computerId}/Item_DeviceControl`,
                        detailsEndpoint: (id: number) => `DeviceControl/${id}`
                    }
                ]

                // Récupération séquentielle pour éviter les timeouts
                for (const { key, endpoint, detailsEndpoint } of componentEndpoints) {
                    try {
                        // Récupérer les composants de base
                        const res = await fetch(`${NEXT_PUBLIC_GLPI_URL}${endpoint}`, {
                            headers: {
                                "Content-Type": "application/json",
                                "Session-Token": sessionToken!,
                                "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                            },
                        })

                        if (res.ok) {
                            const items = await res.json()
                            if (Array.isArray(items) && items.length > 0) {
                                // Récupérer les détails pour chaque composant
                                for (const item of items) {
                                    const componentId = item[`device${key}s_id`]
                                    if (componentId) {
                                        try {
                                            const detailRes = await fetch(
                                                `${NEXT_PUBLIC_GLPI_URL}${detailsEndpoint(componentId)}`,
                                                {
                                                    headers: {
                                                        "Content-Type": "application/json",
                                                        "Session-Token": sessionToken!,
                                                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                                                    },
                                                }
                                            )
                                            if (detailRes.ok) {
                                                const detailData = await detailRes.json()
                                                item.details = { [`Device${key.charAt(0).toUpperCase() + key.slice(1)}`]: detailData }
                                            }
                                        } catch (err) {
                                            console.error(`Erreur détails ${key}`, err)
                                        }
                                    }
                                }
                                componentsData[key] = items
                                console.log(`✅ ${items.length} ${key}(s) récupéré(s) avec détails`)
                            }
                        }
                    } catch (error) {
                        console.error(`Erreur récupération ${key}`, error)
                    }
                    await new Promise(resolve => setTimeout(resolve, 200)) // Pause entre les composants
                }

                return componentsData
            }

            try {
                // Envoyer le début du stream
                sendData({ type: "start", message: "Démarrage récupération complète..." })

                // Initialisation session GLPI
                const sessionRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}initSession`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                        Authorization: `user_token ${NEXT_PUBLIC_GLPI_USER_TOKEN}`,
                    },
                })

                if (!sessionRes.ok) {
                    sendData({ type: "error", message: "Erreur session GLPI" })
                    controller.close()
                    return
                }

                const sessionData = await sessionRes.json()
                sessionToken = sessionData.session_token
                sendData({ type: "progress", message: "Session GLPI initialisée" })

                // Récupération de tous les ordinateurs (limité à 500 pour éviter les timeouts)
                const computersRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}Computer?range=0-500&expand_dropdowns=true`, {
                    headers: {
                        "Content-Type": "application/json",
                        "Session-Token": sessionToken,
                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                    },
                })

                if (!computersRes.ok) {
                    sendData({ type: "error", message: "Erreur récupération ordinateurs" })
                    controller.close()
                    return
                }

                const computers = await computersRes.json()
                sendData({
                    type: "progress",
                    message: `${computers.length} ordinateurs trouvés`,
                    total: computers.length,
                    current: 0,
                    percentage: 0 // Initialisation à 0%
                })

                // Traitement par batch avec récupération complète des détails
                let processedCount = 0
                for (let i = 0; i < computers.length; i += batchSize) {
                    const batch = computers.slice(i, i + batchSize)

                    const batchResults = await Promise.all(
                        batch.map(async (computer: any) => {
                            processedCount++

                            // Notification de progression
                            // Notification de progression
                            sendData({
                                type: "progress",
                                message: `Traitement PC ${computer.name}`,
                                current: processedCount,
                                total: computers.length,
                                percentage: Math.round((processedCount / computers.length) * 100) // Ajoutez cette ligne
                            })

                            try {
                                // 1. Récupération utilisateur assigné
                                let assignedUser = null
                                try {
                                    const userRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}Computer/${computer.id}/User`, {
                                        headers: {
                                            "Content-Type": "application/json",
                                            "Session-Token": sessionToken!,
                                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                                        },
                                    })
                                    if (userRes.ok) {
                                        const users = await userRes.json()
                                        if (users.length > 0) {
                                            const userDetailRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}User/${users[0].id}`, {
                                                headers: {
                                                    "Content-Type": "application/json",
                                                    "Session-Token": sessionToken!,
                                                    "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                                                },
                                            })
                                            assignedUser = userDetailRes.ok ? await userDetailRes.json() : users[0]
                                        }
                                    }
                                } catch (e) {
                                    console.error("Erreur récupération utilisateur", e)
                                }

                                // 2. Récupération OS
                                let operatingSystem = null
                                try {
                                    const osRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}Computer/${computer.id}/OperatingSystem`, {
                                        headers: {
                                            "Content-Type": "application/json",
                                            "Session-Token": sessionToken!,
                                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                                        },
                                    })
                                    if (osRes.ok) {
                                        operatingSystem = await osRes.json()
                                        if (Array.isArray(operatingSystem)) {
                                            operatingSystem = operatingSystem[0]
                                        }
                                    }
                                } catch (e) {
                                    console.error("Erreur récupération OS", e)
                                }

                                // 3. Récupération complète des composants
                                const components = await getFullComponentsDetails(computer.id)

                                // Construction de l'objet final
                                return {
                                    ...computer,
                                    assignedUser,
                                    operatingSystem,
                                    components,
                                    status: computer.states_id,
                                    lastSeen: computer.date_mod || computer.date_creation,
                                }
                            } catch (error) {
                                console.error(`Erreur traitement PC ${computer.id}`, error)
                                return {
                                    ...computer,
                                    assignedUser: null,
                                    operatingSystem: null,
                                    components: {},
                                    error: "Erreur traitement"
                                }
                            }
                        })
                    )

                    // Envoi des résultats du batch
                    for (const result of batchResults) {
                        sendData({
                            type: "computer",
                            data: result,
                            current: processedCount - batchResults.length + batchResults.indexOf(result) + 1,
                            total: computers.length
                        })
                    }

                    // Pause entre les batches pour éviter les timeouts
                    if (i + batchSize < computers.length) {
                        await new Promise(resolve => setTimeout(resolve, 3000))
                    }
                }

                // Fin du stream
                sendData({
                    type: "complete",
                    message: `✅ ${processedCount} ordinateurs traités avec tous les détails`,
                    total: processedCount,
                    current: processedCount,
                    percentage: 100 // Forcer à 100% à la fin
                })
            } catch (error) {
                console.error("Erreur streaming:", error)
                sendData({ type: "error", message: "Erreur lors du streaming" })
            } finally {
                // Fermeture session GLPI
                if (sessionToken) {
                    try {
                        await fetch(`${NEXT_PUBLIC_GLPI_URL}killSession`, {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                "Session-Token": sessionToken,
                                "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                            },
                        })
                    } catch (e) {
                        console.error("Erreur fermeture session", e)
                    }
                }
                controller.close()
            }
        },
    })

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
        },
    })
}