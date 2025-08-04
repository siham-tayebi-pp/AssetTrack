import { type NextRequest, NextResponse } from "next/server"

// Configuration GLPI Cloud Iberma
const GLPI_CONFIG = {
  url: process.env.GLPI_API_URL,
  app_token: process.env.GLPI_APP_TOKEN,
  user_token: process.env.GLPI_USER_TOKEN,
}

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json()
    console.log("🔐 Tentative de connexion pour:", username)

    if (!username || !password) {
      return NextResponse.json(
        {
          error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
        },
        { status: 400 },
      )
    }

    // Vérifier la configuration GLPI
    if (!GLPI_CONFIG.app_token || !GLPI_CONFIG.url || !GLPI_CONFIG.user_token) {
      return NextResponse.json(
        {
          error: "Configuration GLPI requise",
          details: "L'application nécessite une configuration GLPI valide pour fonctionner",
        },
        { status: 500 },
      )
    }

    console.log("🌐 Authentification personnalisée...")
    return await authenticateUser(username, password)
  } catch (error) {
    console.error("❌ Erreur lors de l'authentification:", error)
    return NextResponse.json(
      {
        error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
      },
      { status: 500 },
    )
  }
}

async function authenticateUser(username: string, password: string) {
  let sessionToken = null

  try {
    console.log("🔍 === DÉBUT AUTHENTIFICATION PERSONNALISÉE ===")
    console.log("👤 Utilisateur:", username)

    // 1. Créer une session GLPI avec le token utilisateur (pas avec login/password)
    console.log("🔐 Création session GLPI avec user_token...")
    const sessionResponse = await fetch(`${GLPI_CONFIG.url}/initSession`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "App-Token": GLPI_CONFIG.app_token,
        Authorization: `user_token ${GLPI_CONFIG.user_token}`,
      },
    })

    if (!sessionResponse.ok) {
      console.log("❌ Erreur création session GLPI")
      return NextResponse.json(
        {
          error: "Erreur de connexion au système",
        },
        { status: 500 },
      )
    }

    const sessionData = await sessionResponse.json()
    sessionToken = sessionData.session_token

    if (!sessionToken) {
      return NextResponse.json(
        {
          error: "Erreur de session",
        },
        { status: 500 },
      )
    }

    console.log("✅ Session GLPI créée")

    // 2. Rechercher l'utilisateur par nom d'utilisateur - CORRIGÉ
    console.log("🔍 Recherche utilisateur:", username)

    // Essayer plusieurs méthodes de recherche
    let searchResult = null
    let userId = null

    // Méthode 1: Recherche par le champ "name" (field=1)
    try {
      const searchResponse1 = await fetch(
        `${GLPI_CONFIG.url}/search/User?criteria[0][field]=1&criteria[0][searchtype]=equals&criteria[0][value]=${encodeURIComponent(username)}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "App-Token": GLPI_CONFIG.app_token,
            "Session-Token": sessionToken,
          },
        },
      )

      if (searchResponse1.ok) {
        const result1 = await searchResponse1.json()
        console.log("📊 Recherche par field=1 (name):", result1.totalcount, "résultat(s)")
        if (result1.data && result1.data.length > 0) {
          searchResult = result1
          userId = result1.data[0][2] // L'ID est généralement dans la colonne 2
          console.log("✅ Utilisateur trouvé avec field=1, ID:", userId)
        }
      }
    } catch (error) {
      console.log("⚠️ Erreur recherche field=1:", error)
    }

    // Méthode 2: Si pas trouvé, essayer avec getAllItems et filtrer
    if (!searchResult) {
      console.log("🔍 Tentative avec getAllItems...")
      try {
        const allUsersResponse = await fetch(`${GLPI_CONFIG.url}/User?range=0-1000`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "App-Token": GLPI_CONFIG.app_token,
            "Session-Token": sessionToken,
          },
        })

        if (allUsersResponse.ok) {
          const allUsers = await allUsersResponse.json()
          console.log("📊 Total utilisateurs récupérés:", allUsers.length)

          // Chercher l'utilisateur dans la liste
          const foundUser = allUsers.find(
            (user: any) => user.name === username || user.login === username || user.username === username,
          )

          if (foundUser) {
            userId = foundUser.id
            console.log("✅ Utilisateur trouvé avec getAllItems, ID:", userId)
            // Créer un objet searchResult compatible
            searchResult = {
              data: [[null, null, userId]], // Format compatible avec la suite du code
              totalcount: 1,
            }
          }
        }
      } catch (error) {
        console.log("⚠️ Erreur getAllItems:", error)
      }
    }

    // Vérifier si on a trouvé l'utilisateur
    if (!searchResult || !userId) {
      console.log("❌ Aucun utilisateur trouvé avec ce nom après toutes les tentatives")
      return NextResponse.json(
        {
          error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
        },
        { status: 401 },
      )
    }

    console.log("👤 Utilisateur trouvé - ID:", userId)

    // 3. Récupérer les détails complets de l'utilisateur
    const userDetailResponse = await fetch(`${GLPI_CONFIG.url}/User/${userId}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "App-Token": GLPI_CONFIG.app_token,
        "Session-Token": sessionToken,
      },
    })

    if (!userDetailResponse.ok) {
      console.log("❌ Erreur récupération détails utilisateur")
      return NextResponse.json(
        {
          error: "Erreur récupération utilisateur",
        },
        { status: 500 },
      )
    }

    const userDetails = await userDetailResponse.json()
    console.log("📋 Détails utilisateur récupérés")

    // Vérifier si l'utilisateur est actif
    const isActive = userDetails.is_active === 1 || userDetails.is_active === "1" || userDetails.is_active === true
    if (!isActive) {
      console.log("❌ Utilisateur inactif")
      return NextResponse.json(
        {
          error: "Compte utilisateur désactivé",
        },
        { status: 401 },
      )
    }

    // 4. Vérifier les profils pour déterminer si c'est un admin
    console.log("🔍 === VÉRIFICATION PROFILS UTILISATEUR ===")
    let isAdmin = false

    try {
      const profilesResponse = await fetch(`${GLPI_CONFIG.url}/User/${userId}/Profile_User`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "App-Token": GLPI_CONFIG.app_token,
          "Session-Token": sessionToken,
        },
      })

      if (profilesResponse.ok) {
        const profilesData = await profilesResponse.json()
        console.log("📊 Profils utilisateur récupérés:", profilesData.length || 0)

        if (profilesData && profilesData.length > 0) {
          // Récupérer les détails de chaque profil
          for (const profileUser of profilesData) {
            const profileId = profileUser.profiles_id

            const profileDetailResponse = await fetch(`${GLPI_CONFIG.url}/Profile/${profileId}`, {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
                "App-Token": GLPI_CONFIG.app_token,
                "Session-Token": sessionToken,
              },
            })

            if (profileDetailResponse.ok) {
              const profileDetail = await profileDetailResponse.json()
              const profileName = (profileDetail.name || "").toLowerCase().trim()

              console.log(`🔍 Profil: "${profileDetail.name}" → "${profileName}"`)

              // Vérifier si c'est un profil admin
              const adminPatterns = [
                "super-admin",
                "super admin",
                "superadmin",
                "super administrateur",
                "super-administrateur",
                "super_admin",
                "admin",
                "administrateur",
              ]

              for (const pattern of adminPatterns) {
                if (profileName.includes(pattern)) {
                  isAdmin = true
                  console.log(`✅ ADMIN DÉTECTÉ - Profil: "${profileDetail.name}" - Pattern: "${pattern}"`)
                  break
                }
              }

              if (isAdmin) break
            }
          }
        }
      }
    } catch (profileError) {
      console.log("⚠️ Erreur vérification profils:", profileError)
    }

    console.log("🎯 Type utilisateur déterminé:", isAdmin ? "ADMIN" : "USER")

    // 5. Vérifier le mot de passe selon le type d'utilisateur
    if (isAdmin) {
      console.log("🔐 === VÉRIFICATION MOT DE PASSE ADMIN ===")
      // Pour les admins, vérifier le vrai mot de passe via GLPI
      try {
        const adminAuthResponse = await fetch(`${GLPI_CONFIG.url}/initSession`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "App-Token": GLPI_CONFIG.app_token,
          },
          body: JSON.stringify({
            login: username.trim(),
            password: password.trim(),
          }),
        })

        if (!adminAuthResponse.ok) {
          console.log("❌ Mot de passe admin incorrect")
          return NextResponse.json(
            {
              error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
            },
            { status: 401 },
          )
        }

        // Fermer la session d'authentification admin
        const adminSessionData = await adminAuthResponse.json()
        if (adminSessionData.session_token) {
          try {
            await fetch(`${GLPI_CONFIG.url}/killSession`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "App-Token": GLPI_CONFIG.app_token,
                "Session-Token": adminSessionData.session_token,
              },
            })
          } catch (killError) {
            console.log("⚠️ Erreur fermeture session admin:", killError)
          }
        }

        console.log("✅ Authentification admin réussie")
      } catch (adminAuthError) {
        console.log("❌ Erreur authentification admin:", adminAuthError)
        return NextResponse.json(
          {
            error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
          },
          { status: 401 },
        )
      }
    } else {
      console.log("🔐 === VÉRIFICATION MOT DE PASSE USER ===")
      // Pour les utilisateurs normaux, vérifier que le mot de passe est "iberma123"
      if (password !== "iberma123") {
        console.log("❌ Mot de passe utilisateur incorrect (doit être 'iberma123')")
        return NextResponse.json(
          {
            error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
          },
          { status: 401 },
        )
      }
      console.log("✅ Authentification utilisateur réussie (mot de passe: iberma123)")
    }

    // 6. Construire la réponse utilisateur
    const fullName =
      `${userDetails.firstname || ""} ${userDetails.realname || ""}`.trim() || userDetails.name || username

    console.log("✅ === AUTHENTIFICATION RÉUSSIE ===")
    console.log("👤 Utilisateur:", username)
    console.log("🎯 Type:", isAdmin ? "ADMIN" : "USER")
    console.log("📍 Redirection:", isAdmin ? "Dashboard Admin" : "Dashboard Utilisateur")

    return NextResponse.json({
      success: true,
      user: {
        id: userId,
        username: username,
        fullName: fullName,
        firstname: userDetails.firstname || "",
        realname: userDetails.realname || "",
        email: userDetails.email || "",
        phone: userDetails.phone || "",
        role: isAdmin ? "admin" : "user",
        isActive: true,
        department: userDetails.department || "Non défini",
        source: "glpi-custom-auth",
        redirectTo: isAdmin ? "/dashboard" : "/user-dashboard",
        glpiInfo: userDetails,
      },
    })
  } catch (error) {
    console.error("❌ Erreur authentification:", error)
    return NextResponse.json(
      {
        error: "Pardon, soit l'utilisateur soit le mot de passe sont incorrects",
      },
      { status: 500 },
    )
  } finally {
    // Fermer la session GLPI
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
        console.log("✅ Session GLPI fermée")
      } catch (killError) {
        console.log("⚠️ Erreur fermeture session:", killError)
      }
    }
  }
}
