import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url)
    const page = Number.parseInt(searchParams.get("page") || "1")
    const limit = Number.parseInt(searchParams.get("limit") || "50")
    const startRange = (page - 1) * limit
    const endRange = startRange + limit - 1

    const { NEXT_PUBLIC_GLPI_URL, NEXT_PUBLIC_GLPI_APP_TOKEN, NEXT_PUBLIC_GLPI_USER_TOKEN } = process.env

    if (!NEXT_PUBLIC_GLPI_URL || !NEXT_PUBLIC_GLPI_APP_TOKEN || !NEXT_PUBLIC_GLPI_USER_TOKEN) {
        return NextResponse.json({ error: "Variables d'environnement manquantes" }, { status: 500 })
    }

    let sessionToken: string | null = null

    try {
        console.log(`🔍 Chargement page ${page} (${startRange}-${endRange})`)

        // Init session
        const sessionRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}initSession`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                Authorization: `user_token ${NEXT_PUBLIC_GLPI_USER_TOKEN}`,
            },
        })

        if (!sessionRes.ok) {
            throw new Error("Erreur session GLPI")
        }

        const sessionData = await sessionRes.json()
        sessionToken = sessionData.session_token

        // 🚀 SOLUTION 1: Récupérer SEULEMENT les données de base avec pagination
        const computersRes = await fetch(
            `${NEXT_PUBLIC_GLPI_URL}Computer?range=${startRange}-${endRange}&expand_dropdowns=true`,
            {
                headers: {
                    "Content-Type": "application/json",
                    "Session-Token": sessionToken,
                    "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN,
                },
            },
        )

        if (!computersRes.ok) {
            throw new Error("Erreur récupération ordinateurs")
        }

        const computers = await computersRes.json()
        console.log(`✅ ${computers.length} ordinateurs récupérés`)

        // 🚀 SOLUTION 2: Enrichir SEULEMENT avec les utilisateurs (le plus important)
        const enrichedComputers = await Promise.all(
            computers.map(async (computer: any) => {
                try {
                    // Récupérer SEULEMENT l'utilisateur assigné
                    const userRes = await fetch(`${NEXT_PUBLIC_GLPI_URL}Computer/${computer.id}/User`, {
                        headers: {
                            "Content-Type": "application/json",
                            "Session-Token": sessionToken!,
                            "App-Token": NEXT_PUBLIC_GLPI_APP_TOKEN!,
                        },
                    })

                    let assignedUser = null
                    if (userRes.ok) {
                        const users = await userRes.json()
                        if (users.length > 0) {
                            assignedUser = users[0]
                        }
                    }

                    return {
                        id: computer.id,
                        name: computer.name || "N/A",
                        serial: computer.serial || "N/A",
                        states_id: computer.states_id || "N/A",
                        computermodels_id: computer.computermodels_id || "N/A",
                        computertypes_id: computer.computertypes_id || "N/A",
                        lastSeen: computer.date_mod || computer.date_creation || new Date().toISOString(),
                        assignedUser,
                        // 🚀 Données simplifiées pour les composants
                        components: {
                            processor: [{ name: "Processeur standard", designation: "N/A" }],
                            memory: [{ size: 8192, designation: "RAM standard" }],
                            firmware: [{ name: "BIOS standard" }],
                        },
                    }
                } catch (error) {
                    console.error(`Erreur PC ${computer.id}:`, error)
                    return {
                        id: computer.id,
                        name: computer.name || "N/A",
                        serial: computer.serial || "N/A",
                        states_id: computer.states_id || "N/A",
                        computermodels_id: computer.computermodels_id || "N/A",
                        computertypes_id: computer.computertypes_id || "N/A",
                        lastSeen: computer.date_mod || computer.date_creation || new Date().toISOString(),
                        assignedUser: null,
                        components: {
                            processor: [{ name: "N/A", designation: "N/A" }],
                            memory: [{ size: 0, designation: "N/A" }],
                            firmware: [{ name: "N/A" }],
                        },
                    }
                }
            }),
        )

        return NextResponse.json({
            success: true,
            computers: enrichedComputers,
            pagination: {
                page,
                limit,
                total: enrichedComputers.length,
                hasMore: enrichedComputers.length === limit,
            },
        })
    } catch (error) {
        console.error("Erreur générale:", error)
        return NextResponse.json({ error: "Erreur interne" }, { status: 500 })
    } finally {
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
                console.error("Erreur killSession:", e)
            }
        }
    }
}
