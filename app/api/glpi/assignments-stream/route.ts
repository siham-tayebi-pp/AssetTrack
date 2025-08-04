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
                console.log("🔐 Initializing GLPI session for assignments...")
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

                // Étapes de récupération des données pour les assignments
                const steps = [
                    { name: "Users", endpoint: "User", label: "Utilisateurs" },
                    { name: "Computers", endpoint: "Computer", label: "Ordinateurs" },
                    { name: "Assignments", endpoint: "Assignments", label: "Création des assignments" },
                ]

                const totalSteps = steps.length
                let currentStep = 0
                let allUsers: any[] = []
                let allComputers: any[] = []

                // Étape 1: Récupérer les utilisateurs
                currentStep++
                sendData({
                    type: "progress",
                    current: currentStep,
                    total: totalSteps,
                    currentType: "Utilisateurs",
                })

                console.log("👥 Fetching users...")
                const usersResponse = await fetch(`${NEXT_PUBLIC_GLPI_URL}User?range=0-1000&expand_dropdowns=true`, {
                    headers: {
                        "Content-Type": "application/json",
                        "Session-Token": sessionToken,
                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                    },
                })

                if (usersResponse.ok) {
                    const usersData = await usersResponse.json()
                    if (Array.isArray(usersData)) {
                        allUsers = usersData.filter((user) => user.is_active !== 0)
                        console.log(`✅ ${allUsers.length} utilisateurs actifs récupérés`)

                        sendData({
                            type: "users",
                            users: allUsers,
                        })
                    }
                }

                // Étape 2: Récupérer les ordinateurs
                currentStep++
                sendData({
                    type: "progress",
                    current: currentStep,
                    total: totalSteps,
                    currentType: "Ordinateurs",
                })

                console.log("💻 Fetching computers...")
                const computersResponse = await fetch(`${NEXT_PUBLIC_GLPI_URL}Computer?range=0-1000&expand_dropdowns=true`, {
                    headers: {
                        "Content-Type": "application/json",
                        "Session-Token": sessionToken,
                        "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                    },
                })

                if (computersResponse.ok) {
                    const computersData = await computersResponse.json()
                    if (Array.isArray(computersData)) {
                        allComputers = computersData
                        console.log(`✅ ${allComputers.length} ordinateurs récupérés`)

                        sendData({
                            type: "computers",
                            computers: allComputers,
                        })
                    }
                }

                // Étape 3: Créer les assignments à partir des ordinateurs assignés
                currentStep++
                sendData({
                    type: "progress",
                    current: currentStep,
                    total: totalSteps,
                    currentType: "Création des assignments",
                })

                console.log("📋 Creating assignments from assigned computers...")

                // CORRECTION: Filtrer les ordinateurs qui ont un users_id (string ou number)
                const computersWithUsers = allComputers.filter((comp: any) => {
                    const hasUser =
                        comp.users_id &&
                        comp.users_id !== 0 &&
                        comp.users_id !== "0" &&
                        comp.users_id !== "" &&
                        comp.users_id !== null &&
                        comp.users_id !== undefined

                    if (hasUser) {
                        console.log(`✅ Found assigned computer: ${comp.name} -> User: ${comp.users_id}`)
                    }
                    return hasUser
                })

                console.log(`📊 Computers with users_id: ${computersWithUsers.length}/${allComputers.length}`)

                // Créer les assignments à partir des ordinateurs assignés
                const assignments = computersWithUsers.map((comp: any, index: number) => {
                    // Chercher l'utilisateur par name (car users_id semble être le nom d'utilisateur)
                    const assignedUser = allUsers.find(
                        (user: any) =>
                            user.name === comp.users_id ||
                            user.id === comp.users_id ||
                            user.name?.toLowerCase() === comp.users_id?.toLowerCase(),
                    )

                    const userName = assignedUser
                        ? assignedUser.firstname && assignedUser.realname
                            ? `${assignedUser.firstname} ${assignedUser.realname}`
                            : assignedUser.name || `User ${assignedUser.id}`
                        : comp.users_id // Utiliser directement le users_id comme nom si pas trouvé

                    const assignment = {
                        id: index + 1,
                        computerId: comp.id,
                        userId: assignedUser?.id || comp.users_id, // Utiliser l'ID de l'utilisateur trouvé ou le users_id
                        user: userName,
                        department: comp.groups_id_name || comp.groups_id || "N/A",
                        pc: comp.name,
                        configuration:
                            [
                                comp.computermodels_id_name || comp.computermodels_id,
                                comp.manufacturers_id_name || comp.manufacturers_id,
                            ]
                                .filter(Boolean)
                                .join(" - ") || "N/A",
                        accessories: "", // Sera rempli avec les assets
                        date: comp.date_mod?.split(" ")[0] || new Date().toISOString().split("T")[0],
                        createdBy: "ADMIN",
                        selected: false,
                    }

                    console.log(`📋 Created assignment: ${assignment.pc} -> ${assignment.user}`)
                    return assignment
                })

                console.log(`✅ Created ${assignments.length} real assignments`)

                // Envoyer les assignments
                sendData({
                    type: "assignments",
                    assignments: assignments,
                })

                // CORRECTION: Récupérer les assets spécifiques à chaque utilisateur
                if (assignments.length > 0) {
                    console.log(`📦 Fetching specific assets for each user...`)

                    for (const assignment of assignments) {
                        const userId = assignment.userId
                        console.log(`📦 Fetching assets for user ${userId} (${assignment.user})...`)

                        // Récupérer différents types d'assets spécifiques à cet utilisateur
                        const assetTypes = [
                            { name: "Monitor", endpoint: "Monitor" },
                            { name: "Printer", endpoint: "Printer" },
                            { name: "Phone", endpoint: "Phone" },
                            { name: "Peripheral", endpoint: "Peripheral" },
                            { name: "NetworkEquipment", endpoint: "NetworkEquipment" },
                        ]

                        const userAssets: Record<string, any[]> = {}

                        for (const assetType of assetTypes) {
                            try {
                                let assets: any[] = []

                                // Méthode 1: Recherche par ID utilisateur numérique
                                if (typeof userId === "number") {
                                    console.log(`  🔍 Searching ${assetType.name} by user ID: ${userId}`)
                                    const searchUrl = `${NEXT_PUBLIC_GLPI_URL}${assetType.endpoint}?criteria[0][field]=70&criteria[0][searchtype]=equals&criteria[0][value]=${userId}&range=0-100&expand_dropdowns=true`

                                    const assetResponse = await fetch(searchUrl, {
                                        headers: {
                                            "Content-Type": "application/json",
                                            "Session-Token": sessionToken,
                                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                                        },
                                    })

                                    if (assetResponse.ok) {
                                        const assetData = await assetResponse.json()
                                        assets = Array.isArray(assetData) ? assetData : []
                                    }
                                }

                                // Méthode 2: Si pas de résultats avec l'ID, essayer avec le nom d'utilisateur
                                if (assets.length === 0 && typeof userId === "string") {
                                    console.log(`  🔍 Searching ${assetType.name} by username: ${userId}`)
                                    const searchUrl2 = `${NEXT_PUBLIC_GLPI_URL}${assetType.endpoint}?searchText[users_id]=${encodeURIComponent(userId)}&range=0-100&expand_dropdowns=true`

                                    const assetResponse2 = await fetch(searchUrl2, {
                                        headers: {
                                            "Content-Type": "application/json",
                                            "Session-Token": sessionToken,
                                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                                        },
                                    })

                                    if (assetResponse2.ok) {
                                        const assetData2 = await assetResponse2.json()
                                        assets = Array.isArray(assetData2) ? assetData2 : []
                                    }
                                }

                                // Filtrer les assets qui appartiennent vraiment à cet utilisateur
                                const filteredAssets = assets.filter((asset: any) => {
                                    return (
                                        asset.users_id == userId || asset.users_id_name === userId || asset.users_id === assignment.user
                                    )
                                })

                                userAssets[assetType.name.toLowerCase()] = filteredAssets

                                if (filteredAssets.length > 0) {
                                    console.log(`  ✅ Found ${filteredAssets.length} ${assetType.name}(s) for user ${userId}`)
                                } else {
                                    console.log(`  ℹ️ No ${assetType.name} found for user ${userId}`)
                                }
                            } catch (error) {
                                console.error(`❌ Error fetching ${assetType.name} for user ${userId}:`, error)
                                userAssets[assetType.name.toLowerCase()] = []
                            }
                        }

                        // Envoyer les assets spécifiques à cet utilisateur
                        sendData({
                            type: "userAssets",
                            userId: userId,
                            assets: userAssets,
                        })

                        // Petite pause pour éviter de surcharger l'API
                        await new Promise((resolve) => setTimeout(resolve, 100))
                    }
                }

                // Signaler la fin du stream
                sendData({ type: "complete" })
                console.log("🎉 Assignments stream completed!")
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
