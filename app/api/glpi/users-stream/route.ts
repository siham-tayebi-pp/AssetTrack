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
                console.log("🔐 Initializing GLPI session for users...")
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

                // Étapes de récupération des utilisateurs
                const steps = [
                    { name: "Users", endpoint: "User", label: "Utilisateurs" },
                    { name: "UserEmails", endpoint: "UserEmail", label: "Emails utilisateurs" },
                    { name: "Profiles", endpoint: "Profile", label: "Profils" },
                ]

                const totalSteps = steps.length
                let currentStep = 0
                let allUsers: any[] = []
                const userEmails: any[] = []
                let profiles: any[] = []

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
                        allUsers = usersData
                        console.log(`✅ ${allUsers.length} utilisateurs récupérés`)
                    }
                }

                // Étape 2: Récupérer les emails (pour les 50 premiers utilisateurs)
                currentStep++
                sendData({
                    type: "progress",
                    current: currentStep,
                    total: totalSteps,
                    currentType: "Emails utilisateurs",
                })

                console.log("📧 Fetching user emails...")
                const emailPromises = allUsers.slice(0, 50).map(async (user) => {
                    try {
                        const emailRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}User/${user.id}/UserEmail`, {
                            headers: {
                                "Content-Type": "application/json",
                                "Session-Token": sessionToken,
                                "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                            },
                        })
                        if (emailRes.ok) {
                            const emailData = await emailRes.json()
                            const email = Array.isArray(emailData) && emailData.length > 0 ? emailData[0].email : ""
                            return { ...user, email }
                        }
                        return { ...user, email: "" }
                    } catch (error) {
                        return { ...user, email: "" }
                    }
                })

                const usersWithEmails = await Promise.all(emailPromises)
                const remainingUsers = allUsers.slice(50).map((user) => ({ ...user, email: "" }))
                const finalUsers = [...usersWithEmails, ...remainingUsers]

                // Étape 3: Récupérer les profils
                currentStep++
                sendData({
                    type: "progress",
                    current: currentStep,
                    total: totalSteps,
                    currentType: "Profils",
                })

                console.log("📋 Fetching profiles...")
                try {
                    const profilesResponse = await fetch(`${NEXT_PUBLIC_GLPI_URL}Profile?range=0-100`, {
                        headers: {
                            "Content-Type": "application/json",
                            "Session-Token": sessionToken,
                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                        },
                    })

                    if (profilesResponse.ok) {
                        const profilesData = await profilesResponse.json()
                        if (Array.isArray(profilesData)) {
                            profiles = profilesData
                            console.log(`✅ ${profiles.length} profils récupérés`)
                        }
                    }
                } catch (error) {
                    console.warn("⚠️ Erreur récupération profils:", error)
                }

                // Envoyer les utilisateurs
                sendData({
                    type: "items",
                    items: finalUsers,
                    itemType: "Users",
                })

                // Envoyer les profils séparément si nécessaire
                if (profiles.length > 0) {
                    sendData({
                        type: "profiles",
                        profiles: profiles,
                    })
                }

                // Signaler la fin du stream
                sendData({ type: "complete" })
                console.log("🎉 Users stream completed!")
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
