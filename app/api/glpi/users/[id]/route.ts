import { type NextRequest, NextResponse } from "next/server"

const GLPI_CONFIG = {
    url: process.env.GLPI_API_URL,
    app_token: process.env.GLPI_APP_TOKEN,
    user_token: process.env.GLPI_USER_TOKEN,
}

// PUT - Modifier un utilisateur
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
    let sessionToken = null
    try {
        const userId = params.id
        const updateData = await request.json()
        console.log("🔧 === DÉBUT MODIFICATION UTILISATEUR ===")
        console.log("🆔 ID utilisateur:", userId)
        console.log("📝 Données à modifier:", updateData)

        if (!GLPI_CONFIG.app_token || !GLPI_CONFIG.url || !GLPI_CONFIG.user_token) {
            return NextResponse.json({ error: "Configuration GLPI manquante" }, { status: 500 })
        }

        // 1. Créer une session GLPI
        const initResponse = await fetch(`${GLPI_CONFIG.url}/initSession`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "App-Token": GLPI_CONFIG.app_token,
                Authorization: `user_token ${GLPI_CONFIG.user_token}`,
            },
        })

        if (!initResponse.ok) {
            console.log("❌ Échec création session")
            return NextResponse.json({ error: "Erreur d'authentification GLPI" }, { status: 500 })
        }

        const sessionData = await initResponse.json()
        sessionToken = sessionData.session_token

        if (!sessionToken) {
            return NextResponse.json({ error: "Erreur de session GLPI" }, { status: 500 })
        }

        console.log("✅ Session GLPI créée")

        // 2. Préparer les données pour GLPI
        const glpiUpdateData: any = {}

        // Mapping des champs
        if (updateData.username) glpiUpdateData.name = updateData.username
        if (updateData.firstname) glpiUpdateData.firstname = updateData.firstname
        if (updateData.lastname) glpiUpdateData.realname = updateData.lastname
        if (updateData.email) glpiUpdateData.email = updateData.email
        if (updateData.phone) glpiUpdateData.phone = updateData.phone
        if (updateData.phone2) glpiUpdateData.phone2 = updateData.phone2
        if (updateData.mobile) glpiUpdateData.mobile = updateData.mobile
        if (updateData.matricule) glpiUpdateData.registration_number = updateData.matricule
        if (updateData.comments) glpiUpdateData.comment = updateData.comments
        if (updateData.password) glpiUpdateData.password = updateData.password

        // État actif
        glpiUpdateData.is_active = updateData.isActive ? 1 : 0

        console.log("📤 Données GLPI préparées:", glpiUpdateData)

        // 3. Modifier l'utilisateur dans GLPI
        const updateResponse = await fetch(`${GLPI_CONFIG.url}/User/${userId}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "App-Token": GLPI_CONFIG.app_token,
                "Session-Token": sessionToken,
            },
            body: JSON.stringify({
                input: glpiUpdateData,
            }),
        })

        console.log("📡 Status modification:", updateResponse.status)

        if (!updateResponse.ok) {
            const errorText = await updateResponse.text()
            console.log("❌ Erreur modification:", errorText)
            return NextResponse.json(
                {
                    success: false,
                    error: `Erreur lors de la modification: ${errorText}`,
                },
                { status: 400 },
            )
        }

        const updateResult = await updateResponse.json()
        console.log("✅ Résultat modification:", updateResult)

        // 4. Gérer les profils si spécifié
        if (updateData.profileId && updateData.profileId !== "") {
            console.log("👤 Mise à jour du profil utilisateur:", updateData.profileId)
            try {
                // D'abord, supprimer les anciens profils
                const deleteProfileResponse = await fetch(`${GLPI_CONFIG.url}/Profile_User`, {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": GLPI_CONFIG.app_token,
                        "Session-Token": sessionToken,
                    },
                    body: JSON.stringify({
                        input: {
                            users_id: Number.parseInt(userId),
                        },
                    }),
                })

                console.log("🗑️ Suppression anciens profils:", deleteProfileResponse.status)

                // Puis ajouter le nouveau profil
                const addProfileResponse = await fetch(`${GLPI_CONFIG.url}/Profile_User`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": GLPI_CONFIG.app_token,
                        "Session-Token": sessionToken,
                    },
                    body: JSON.stringify({
                        input: {
                            users_id: Number.parseInt(userId),
                            profiles_id: Number.parseInt(updateData.profileId),
                            entities_id: 0, // Entité racine par défaut
                            is_recursive: 1,
                        },
                    }),
                })

                console.log("➕ Ajout nouveau profil:", addProfileResponse.status)

                if (addProfileResponse.ok) {
                    const profileResult = await addProfileResponse.json()
                    console.log("✅ Profil ajouté:", profileResult)
                }
            } catch (profileError) {
                console.log("⚠️ Erreur gestion profil:", profileError)
                // Ne pas faire échouer toute la modification pour une erreur de profil
            }
        }

        return NextResponse.json({
            success: true,
            message: "Utilisateur modifié avec succès",
            data: updateResult,
        })
    } catch (error) {
        console.error("❌ Erreur modification utilisateur:", error)
        return NextResponse.json(
            {
                success: false,
                error: "Erreur lors de la modification de l'utilisateur",
            },
            { status: 500 },
        )
    } finally {
        // Fermer la session
        if (sessionToken) {
            try {
                await fetch(`${GLPI_CONFIG.url}/killSession`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": GLPI_CONFIG.app_token,
                        "Session-Token": sessionToken,
                    },
                })
                console.log("✅ Session fermée")
            } catch (error) {
                console.log("⚠️ Erreur fermeture session:", error)
            }
        }
    }
}

// DELETE - Supprimer/Désactiver un utilisateur (MODIFIÉ)
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
    let sessionToken = null
    try {
        const userId = params.id
        const url = new URL(request.url)
        const permanent = url.searchParams.get("permanent") === "true"

        console.log("🗑️ === DÉBUT SUPPRESSION UTILISATEUR ===")
        console.log("🆔 ID utilisateur:", userId)
        console.log("🔥 Suppression définitive:", permanent)

        if (!GLPI_CONFIG.app_token || !GLPI_CONFIG.url || !GLPI_CONFIG.user_token) {
            return NextResponse.json({ error: "Configuration GLPI manquante" }, { status: 500 })
        }

        // 1. Créer une session GLPI
        const initResponse = await fetch(`${GLPI_CONFIG.url}/initSession`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "App-Token": GLPI_CONFIG.app_token,
                Authorization: `user_token ${GLPI_CONFIG.user_token}`,
            },
        })

        if (!initResponse.ok) {
            return NextResponse.json({ error: "Erreur d'authentification GLPI" }, { status: 500 })
        }

        const sessionData = await initResponse.json()
        sessionToken = sessionData.session_token

        if (!sessionToken) {
            return NextResponse.json({ error: "Erreur de session GLPI" }, { status: 500 })
        }

        console.log("✅ Session GLPI créée")

        // 2. Choisir entre désactivation ou suppression définitive
        if (permanent) {
            // SUPPRESSION DÉFINITIVE
            console.log("🔥 Suppression définitive de l'utilisateur")

            const deleteResponse = await fetch(`${GLPI_CONFIG.url}/User/${userId}?force_purge=1`, {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                    "App-Token": GLPI_CONFIG.app_token,
                    "Session-Token": sessionToken,
                },
            })

            console.log("📡 Status suppression définitive:", deleteResponse.status)

            if (!deleteResponse.ok) {
                const errorText = await deleteResponse.text()
                console.log("❌ Erreur suppression définitive:", errorText)
                return NextResponse.json(
                    {
                        success: false,
                        error: `Erreur lors de la suppression définitive: ${errorText}`,
                    },
                    { status: 400 },
                )
            }

            const result = await deleteResponse.json()
            console.log("✅ Utilisateur supprimé définitivement:", result)

            return NextResponse.json({
                success: true,
                message: "Utilisateur supprimé définitivement avec succès",
                data: result,
            })
        } else {
            // DÉSACTIVATION (comportement actuel)
            console.log("⏸️ Désactivation de l'utilisateur")

            const deactivateResponse = await fetch(`${GLPI_CONFIG.url}/User/${userId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "App-Token": GLPI_CONFIG.app_token,
                    "Session-Token": sessionToken,
                },
                body: JSON.stringify({
                    input: {
                        is_active: 0,
                        comment: `Utilisateur désactivé le ${new Date().toLocaleString("fr-FR")}`,
                    },
                }),
            })

            console.log("📡 Status désactivation:", deactivateResponse.status)

            if (!deactivateResponse.ok) {
                const errorText = await deactivateResponse.text()
                console.log("❌ Erreur désactivation:", errorText)
                return NextResponse.json(
                    {
                        success: false,
                        error: `Erreur lors de la désactivation: ${errorText}`,
                    },
                    { status: 400 },
                )
            }

            const result = await deactivateResponse.json()
            console.log("✅ Utilisateur désactivé:", result)

            return NextResponse.json({
                success: true,
                message: "Utilisateur désactivé avec succès",
                data: result,
            })
        }
    } catch (error) {
        console.error("❌ Erreur suppression utilisateur:", error)
        return NextResponse.json(
            {
                success: false,
                error: "Erreur lors de la suppression de l'utilisateur",
            },
            { status: 500 },
        )
    } finally {
        // Fermer la session
        if (sessionToken) {
            try {
                await fetch(`${GLPI_CONFIG.url}/killSession`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "App-Token": GLPI_CONFIG.app_token,
                        "Session-Token": sessionToken,
                    },
                })
                console.log("✅ Session fermée")
            } catch (error) {
                console.log("⚠️ Erreur fermeture session:", error)
            }
        }
    }
}
