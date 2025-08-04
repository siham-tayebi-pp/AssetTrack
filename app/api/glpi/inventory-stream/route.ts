import type { NextRequest } from "next/server"

export async function GET(req: NextRequest) {
    const { NEXT_PUBLIC_GLPI_URL, NEXT_PUBLIC_GLPI_APP_TOKEN, NEXT_PUBLIC_GLPI_USER_TOKEN } = process.env

    if (!NEXT_PUBLIC_GLPI_URL || !NEXT_PUBLIC_GLPI_APP_TOKEN || !NEXT_PUBLIC_GLPI_USER_TOKEN) {
        return new Response("Variables d'environnement manquantes", { status: 500 })
    }

    const encoder = new TextEncoder()
    let sessionToken: string | null = null

    const stream = new ReadableStream({
        async start(controller) {
            try {
                // Fonction helper pour envoyer des données
                const sendData = (data: any) => {
                    const chunk = encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
                    controller.enqueue(chunk)
                }

                // Init session GLPI
                console.log("🔐 Initializing GLPI session...")
                const sessionRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}initSession`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                        Authorization: `user_token ${NEXT_PUBLIC_GLPI_USER_TOKEN}`,
                    },
                })

                if (!sessionRes.ok) {
                    const error = await sessionRes.text()
                    sendData({ type: "error", message: "Erreur session GLPI: " + error })
                    controller.close()
                    return
                }

                const sessionData = await sessionRes.json()
                sessionToken = sessionData.session_token

                // Types d'équipements à récupérer
                const equipmentTypes = [
                    { name: "Computer", endpoint: "Computer", label: "Ordinateurs" },
                    { name: "Monitor", endpoint: "Monitor", label: "Écrans" },
                    { name: "Printer", endpoint: "Printer", label: "Imprimantes" },
                    { name: "NetworkEquipment", endpoint: "NetworkEquipment", label: "Équipements réseau" },
                    { name: "Phone", endpoint: "Phone", label: "Téléphones" },
                ]

                const totalTypes = equipmentTypes.length
                let currentTypeIndex = 0

                // Traiter chaque type d'équipement
                for (const equipmentType of equipmentTypes) {
                    currentTypeIndex++

                    sendData({
                        type: "progress",
                        current: currentTypeIndex,
                        total: totalTypes,
                        currentType: equipmentType.label,
                    })

                    console.log(`📦 Fetching ${equipmentType.label}...`)

                    try {
                        const response = await fetch(
                            `${NEXT_PUBLIC_GLPI_URL}${equipmentType.endpoint}?range=0-1000&expand_dropdowns=true`,
                            {
                                headers: {
                                    "Content-Type": "application/json",
                                    "Session-Token": sessionToken,
                                    "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                                },
                            },
                        )

                        if (response.ok) {
                            const data = await response.json()

                            if (Array.isArray(data) && data.length > 0) {
                                // Transformer les données selon le type
                                const transformedItems = data.map((item: any) => {
                                    const baseItem = {
                                        id: item.id,
                                        name: item.name,
                                        type: equipmentType.name,
                                        serial: item.serial,
                                        otherserial: item.otherserial,
                                        status: item.states_id_name || item.states_id || "N/A",
                                        date_creation: item.date_creation,
                                        date_mod: item.date_mod,
                                        locations_id: item.locations_id,
                                        states_id: item.states_id,
                                        assignedUser: item.users_id
                                            ? {
                                                id: item.users_id,
                                                name: item.users_id_name || `User ${item.users_id}`,
                                                firstname: item.users_id_firstname,
                                                realname: item.users_id_realname,
                                            }
                                            : null,
                                    }

                                    // Ajouter les champs spécifiques selon le type
                                    switch (equipmentType.name) {
                                        case "Computer":
                                            return {
                                                ...baseItem,
                                                brand: item.manufacturers_id_name || item.manufacturers_id,
                                                model: item.computermodels_id_name || item.computermodels_id,
                                                manufacturers_id: item.manufacturers_id_name || item.manufacturers_id,
                                            }
                                        case "Monitor":
                                            return {
                                                ...baseItem,
                                                brand: item.manufacturers_id_name || item.manufacturers_id,
                                                model: item.monitormodels_id_name || item.monitormodels_id,
                                                manufacturers_id: item.manufacturers_id_name || item.manufacturers_id,
                                            }
                                        case "Printer":
                                            return {
                                                ...baseItem,
                                                brand: item.manufacturers_id_name || item.manufacturers_id,
                                                model: item.printermodels_id_name || item.printermodels_id,
                                                manufacturers_id: item.manufacturers_id_name || item.manufacturers_id,
                                            }
                                        case "NetworkEquipment":
                                            return {
                                                ...baseItem,
                                                brand: item.manufacturers_id_name || item.manufacturers_id,
                                                model: item.networkequipmentmodels_id_name || item.networkequipmentmodels_id,
                                                manufacturers_id: item.manufacturers_id_name || item.manufacturers_id,
                                            }
                                        case "Phone":
                                            return {
                                                ...baseItem,
                                                brand: item.manufacturers_id_name || item.manufacturers_id,
                                                model: item.phonemodels_id_name || item.phonemodels_id,
                                                manufacturers_id: item.manufacturers_id_name || item.manufacturers_id,
                                            }
                                        default:
                                            return baseItem
                                    }
                                })

                                // Envoyer les éléments transformés
                                sendData({
                                    type: "items",
                                    items: transformedItems,
                                    itemType: equipmentType.name,
                                })

                                console.log(`✅ Sent ${transformedItems.length} ${equipmentType.label}`)
                            }
                        } else {
                            console.warn(`⚠️ Failed to fetch ${equipmentType.label}: ${response.status}`)
                        }
                    } catch (error) {
                        console.error(`❌ Error fetching ${equipmentType.label}:`, error)
                        // Continue avec le type suivant même en cas d'erreur
                    }

                    // Petite pause entre les requêtes pour éviter de surcharger l'API
                    await new Promise((resolve) => setTimeout(resolve, 100))
                }

                // Signaler la fin du stream
                sendData({ type: "complete" })
                console.log("🎉 Inventory stream completed!")
            } catch (error) {
                console.error("❌ Stream error:", error)
                const sendData = (data: any) => {
                    const chunk = encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
                    controller.enqueue(chunk)
                }
                sendData({
                    type: "error",
                    message: error instanceof Error ? error.message : "Erreur inconnue",
                })
            } finally {
                // Nettoyer la session GLPI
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
                        console.log("🔐 GLPI session closed")
                    } catch (e) {
                        console.error("❌ Error closing GLPI session:", e)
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
