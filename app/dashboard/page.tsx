"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Package,
  Users,
  BarChart3,
  LogOut,
  Shield,
  CheckSquare,
  Monitor,
  Laptop,
  MemoryStick,
  Cpu,
  Clock,
  UserIcon,
  AlertTriangle,
  Search,
  Settings,
  Loader2,
  RefreshCw,
  Zap,
  Play,
  Pause,
  HardDrive,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { useDebounce } from "@/lib/hooks/use-debounce"
import { useGLPIStream } from "@/lib/hooks/use-glpi-stream"
import { StreamingProgress } from "@/components/streaming-progress"

type User = {
  id: number
  username: string
  nom: string
  prenom: string
  role: string
}

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null)
  const [statuses, setStatuses] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [activeTab, setActiveTab] = useState("all")
  const [apiMode, setApiMode] = useState<"fast" | "complete">("fast")
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(true)
  const [nextUpdateTime, setNextUpdateTime] = useState<Date | null>(null)
  const [lastAutoUpdate, setLastAutoUpdate] = useState<Date | null>(null)
  const [loadTime, setLoadTime] = useState<number | null>(null)
  const [autoUpdateLoading, setAutoUpdateLoading] = useState(false)
  const [updateHistory, setUpdateHistory] = useState<any[]>([])

  const AUTO_UPDATE_INTERVAL = 60 * 1000 // 30 minutes en millisecondes
  const router = useRouter()
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // 🚀 NOUVEAU: Hook de streaming
  const { computers: glpiPcs, loading, progress, error, completed, startStream, stopStream } = useGLPIStream()

  useEffect(() => {
    const userData = localStorage.getItem("user")
    if (!userData) {
      router.push("/")
      return
    }
    setUser(JSON.parse(userData))
    fetchStatuses()
    fetchGlpiPcs()
    // Démarrer le streaming automatiquement
    startStream(apiMode)
  }, [router, apiMode, startStream])

  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null
    if (autoUpdateEnabled && statuses.length > 0) {
      console.log("🕐 Planification automatique activée - Mise à jour toutes les 30 minutes")
      // Calculer le prochain temps de mise à jour
      const nextUpdate = new Date(Date.now() + AUTO_UPDATE_INTERVAL)
      setNextUpdateTime(nextUpdate)
      intervalId = setInterval(() => {
        console.log("⏰ Déclenchement automatique de la mise à jour des statuts")
        performAutoStatusUpdate(true) // true = mode automatique
      }, AUTO_UPDATE_INTERVAL)

      // Première mise à jour après 2 minutes de chargement initial
      const initialTimeout = setTimeout(
        () => {
          console.log("🚀 Première mise à jour automatique après chargement")
          performAutoStatusUpdate(true)
        },
        2 * 60 * 1000,
      ) // 2 minutes

      return () => {
        if (intervalId) clearInterval(intervalId)
        clearTimeout(initialTimeout)
      }
    } else {
      setNextUpdateTime(null)
    }

    return () => {
      if (intervalId) clearInterval(intervalId)
    }
  }, [autoUpdateEnabled, statuses.length, glpiPcs])

  // Fonction pour changer de mode et redémarrer le streaming
  const switchMode = useCallback(
    (newMode: "fast" | "complete") => {
      setApiMode(newMode)
      startStream(newMode)
    },
    [startStream],
  )

  const testGLPIConnection = async () => {
    try {
      console.log("Testing GLPI connection...")
      const response = await fetch("/api/glpi/test")
      const data = await response.json()
      if (data.success) {
        alert(
          `Connexion GLPI réussie!\n\nOrdinateurs: ${data.data.computersCount}\nUtilisateurs: ${data.data.usersCount}`,
        )
      } else {
        alert(`Erreur de connexion GLPI:\n${data.error}`)
      }
    } catch (error) {
      console.error("Erreur lors du test GLPI:", error)
      alert(`Erreur lors du test: ${error instanceof Error ? error.message : "Erreur inconnue"}`)
    }
  }

  // Récupérer les statuts depuis GLPI
  const fetchStatuses = useCallback(async () => {
    try {
      console.log("🔍 Récupération des statuts depuis GLPI...")
      const response = await fetch("/api/statuses")
      if (response.ok) {
        const data = await response.json()
        if (data.statuses && Array.isArray(data.statuses)) {
          setStatuses(data.statuses)
          console.log(`✅ ${data.statuses.length} statuts chargés`)
        }
      }
    } catch (error) {
      console.error("❌ Erreur lors du chargement des statuts:", error)
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem("user")
    router.push("/")
  }

  const determineStatus = useCallback((pc: any) => {
    const statesId = (pc.states_id || "").toString().toLowerCase().trim()
    if (statesId === "affecté" || statesId === "affecte") return "Affecté"
    if (statesId === "délégué" || statesId === "delegue") return "Délégué"
    if (statesId === "non affecté" || statesId === "non affecte" || statesId === "" || statesId === "Expiré") return "Non affecté"
    if (statesId === "en congé" || statesId === "en conge") return "En congé"
    if (statesId === "en transition") return "En transition"
    if (!pc.assignedUser) return "Non affecté"
    return "Affecté"
  }, [])

  // Statistiques
  const stats = useMemo(() => {
    return {
      total: glpiPcs.length,
      assigned: glpiPcs.filter((pc) => determineStatus(pc) === "Affecté").length,
      delegate: glpiPcs.filter((pc) => determineStatus(pc) === "Délégué").length,
      transition: glpiPcs.filter((pc) => determineStatus(pc) === "En transition").length,
      vacation: glpiPcs.filter((pc) => determineStatus(pc) === "En congé").length,
      unassigned: glpiPcs.filter((pc) => determineStatus(pc) === "Non affecté").length,
    }
  }, [glpiPcs, determineStatus])

  // Filtrage
  const filteredUsers = useMemo(() => {
    let filtered = glpiPcs
    if (activeTab !== "all") {
      filtered = filtered.filter((pc) => determineStatus(pc) === activeTab)
    }
    if (debouncedSearchTerm) {
      filtered = filtered.filter((pc) =>
        [pc.name || "", pc.assignedUser?.firstname || "", pc.assignedUser?.realname || "", pc.serial || ""]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(debouncedSearchTerm.toLowerCase())),
      )
    }
    return filtered
  }, [glpiPcs, activeTab, debouncedSearchTerm, determineStatus])

  // 🚀 FONCTION REMPLACÉE PAR LE STREAMING
  const fetchGlpiPcs = useCallback(async () => {
    console.log("⚠️ fetchGlpiPcs appelée - Utilisation du streaming recommandée")
    // Utiliser le streaming à la place
    startStream(apiMode)
  }, [startStream, apiMode])

  const displayValue = useCallback((value: any) => {
    if (value === null || value === undefined || value === "" || value === 0 || value === "0") {
      return "N/A"
    }
    return value
  }, [])

  // 🔧 FONCTION PROCESSEUR - GÈRE LES DEUX STRUCTURES
  const getProcessorInfo = useCallback((components: any) => {
    console.log("🔍 DEBUG Processor components:", components?.processor)

    if (!components?.processor || !Array.isArray(components.processor) || components.processor.length === 0) {
      console.log("❌ Aucun processeur trouvé")
      return "N/A"
    }

    const processor = components.processor[0]
    console.log("🔧 Premier processeur:", processor)

    // 🔧 GÈRE LES DEUX STRUCTURES : complète ET basique
    const processorName =
      processor.details?.DeviceProcessor?.designation || // Structure complète
      processor.details?.DeviceProcessor?.name ||
      processor.name || // Structure basique
      processor.designation ||
      "Processeur inconnu"

    console.log("✅ Processeur trouvé:", processorName)
    return processorName
  }, [])

  // 🔧 FONCTION MÉMOIRE - GÈRE LES DEUX STRUCTURES
  const getMemoryInfo = useCallback((components: any) => {
    console.log("🔍 DEBUG Memory components:", components?.memory)

    if (!components?.memory || !Array.isArray(components.memory) || components.memory.length === 0) {
      console.log("❌ Aucune mémoire trouvée")
      return "N/A"
    }

    // Calculer la taille totale
    let totalSize = 0
    const memoryDetails = []

    components.memory.forEach((mem: any, index: number) => {
      console.log(`🔧 Mémoire ${index}:`, mem)

      // 🔧 GÈRE LES DEUX STRUCTURES pour la taille
      if (mem?.size) {
        const size = Number.parseInt(mem.size) || 0
        totalSize += size
        console.log(`📊 Taille mémoire ${index}: ${size}MB`)
      }

      // 🔧 GÈRE LES DEUX STRUCTURES pour le nom
      const memoryName =
        mem.details?.DeviceMemory?.designation || // Structure complète
        mem.details?.DeviceMemory?.name ||
        mem.name || // Structure basique
        mem.designation

      if (memoryName) {
        memoryDetails.push(memoryName)
      }
    })

    // Si on a une taille totale calculée
    if (totalSize > 0) {
      const totalGB = Math.round(totalSize / 1024)
      const result = `${totalGB}GB RAM`
      console.log("✅ Mémoire calculée:", result)
      return result
    }

    // Si pas de taille mais des désignations
    if (memoryDetails.length > 0) {
      console.log("✅ Mémoire (désignation):", memoryDetails[0])
      return memoryDetails[0]
    }

    // Fallback pour structure basique
    const fallback = components.memory[0]?.designation || components.memory[0]?.name || "8GB RAM"
    console.log("✅ Mémoire (fallback):", fallback)
    return fallback
  }, [])

  // 🔧 FONCTION FIRMWARE - GÈRE LES DEUX STRUCTURES
  const getFirmwareInfo = useCallback((components: any) => {
    console.log("🔍 DEBUG Firmware components:", components?.firmware)

    if (!components?.firmware || !Array.isArray(components.firmware) || components.firmware.length === 0) {
      console.log("❌ Aucun firmware trouvé")
      return "N/A"
    }

    const firmware = components.firmware[0]
    console.log("🔧 Premier firmware:", firmware)

    // 🔧 GÈRE LES DEUX STRUCTURES
    const firmwareName =
      firmware.details?.DeviceFirmware?.designation || // Structure complète
      firmware.details?.DeviceFirmware?.name ||
      firmware.details?.DeviceFirmware?.version ||
      firmware.name || // Structure basique
      firmware.designation ||
      firmware.version ||
      "Firmware inconnu"

    console.log("✅ Firmware trouvé:", firmwareName)
    return firmwareName
  }, [])

  // Fonction pour calculer le temps écoulé depuis la dernière activité
  const calculateTimeSinceLastActivity = useCallback((lastSeen: string) => {
    if (!lastSeen || lastSeen === "N/A") return null
    const now = new Date()
    const lastSeenDate = new Date(lastSeen)
    const diffMs = now.getTime() - lastSeenDate.getTime()
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    return { diffMs, diffHours, diffDays }
  }, [])

  // Fonction pour déterminer le nouveau statut basé sur l'inactivité
  const determineNewStatusByInactivity = useCallback(
    (pc: any) => {
      const timeDiff = calculateTimeSinceLastActivity(pc.lastSeen)
      if (!timeDiff) return null
      const { diffHours, diffDays } = timeDiff
      const currentStatus = determineStatus(pc)

      // Si déjà "Non affecté" ou "Délégué", pas besoin de changer
      if (currentStatus === "Non affecté" || currentStatus === "Délégué") return null

      // Règles de mise à jour automatique
      if (diffDays >= 30) {
        // Plus d'1 mois
        return { newStatus: "désaffecté", reason: `Inactif depuis ${diffDays} jours` }
      } else if (diffDays >= 7) {
        // Plus d'1 semaine
        return { newStatus: "En congé", reason: `Inactif depuis ${diffDays} jours` }
      } else if (diffHours >= 24) {
        // Plus de 24h
        return { newStatus: "En transition", reason: `Inactif depuis ${diffHours} heures` }
      } else if (diffHours < 24 && currentStatus != "Affecté") {
        // Moins de 24h
        return { newStatus: "Affecté", reason: `Actif depuis ${diffHours} heures` }
      }

      return null
    },
    [calculateTimeSinceLastActivity, determineStatus],
  )

  // Fonction pour mettre à jour automatiquement les statuts via l'API computer
  const performAutoStatusUpdate = async (isAutomatic = false) => {
    if (statuses.length === 0) {
      if (!isAutomatic) {
        alert("⚠️ Impossible de faire la mise à jour : statuts GLPI non chargés")
      }
      return
    }

    setAutoUpdateLoading(true)
    try {
      const updateTime = new Date()
      console.log(
        `🔄 ${isAutomatic ? "Mise à jour automatique" : "Mise à jour manuelle"} démarrée à ${updateTime.toLocaleString("fr-FR")}`,
      )

      // Préparer les données pour la mise à jour
      const computersToUpdate = glpiPcs
        .map((pc) => {
          const statusUpdate = determineNewStatusByInactivity(pc)
          if (statusUpdate && pc.assignedUser) {
            return {
              id: pc.id,
              name: pc.name,
              lastSeen: pc.lastSeen,
              currentStatus: determineStatus(pc),
              newStatus: statusUpdate.newStatus,
              reason: statusUpdate.reason,
              assignedUser: pc.assignedUser,
            }
          }
          return null
        })
        .filter(Boolean)

      if (computersToUpdate.length === 0) {
        console.log("ℹ️ Aucune mise à jour nécessaire")
        // Ajouter à l'historique même si aucune mise à jour
        const historyEntry = {
          timestamp: updateTime,
          type: isAutomatic ? "Automatique" : "Manuelle",
          updatesCount: 0,
          errorsCount: 0,
          message: "Aucune mise à jour nécessaire",
          updates: [],
        }
        setUpdateHistory((prev) => [historyEntry, ...prev.slice(0, 9)]) // Garder les 10 dernières
        if (!isAutomatic) {
          alert("ℹ️ Aucune mise à jour de statut nécessaire")
        }
        return
      }

      console.log(`📝 ${computersToUpdate.length} PC(s) à mettre à jour:`, computersToUpdate)

      // Appeler l'API computer avec les mises à jour
      const response = await fetch("/api/glpi/computer", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto-update-status",
          computers: computersToUpdate,
          statuses: statuses,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        console.log("✅ Résultat mise à jour:", result)
        setLastAutoUpdate(updateTime)

        // Calculer le prochain temps de mise à jour
        if (isAutomatic) {
          const nextUpdate = new Date(Date.now() + AUTO_UPDATE_INTERVAL)
          setNextUpdateTime(nextUpdate)
        }

        // Ajouter à l'historique
        const historyEntry = {
          timestamp: updateTime,
          type: isAutomatic ? "Automatique" : "Manuelle",
          updatesCount: result.updates?.length || 0,
          errorsCount: result.errors?.length || 0,
          message: result.message || "Mise à jour terminée",
          updates: result.updates || [],
        }
        setUpdateHistory((prev) => [historyEntry, ...prev.slice(0, 9)]) // Garder les 10 dernières

        if (result.success && result.updates && result.updates.length > 0) {
          const updates = result.updates
          if (!isAutomatic) {
            alert(
              `✅ Mise à jour ${isAutomatic ? "automatique" : "manuelle"} terminée!\n\n${updates.length} PC(s) mis à jour:\n${updates
                .slice(0, 5)
                .map((u) => `${u.computerName}: ${u.oldStatus} → ${u.newStatus}`)
                .join("\n")}${updates.length > 5 ? "\n..." : ""}`,
            )
          } else {
            console.log(`✅ Mise à jour automatique terminée: ${updates.length} PC(s) mis à jour`)
          }

          // Recharger les données pour refléter les changements
          await refresh()
        } else {
          if (!isAutomatic) {
            alert("ℹ️ Aucune mise à jour de statut nécessaire")
          }
        }
      } else {
        const errorData = await response.json()
        console.error("❌ Erreur mise à jour:", errorData)

        // Ajouter l'erreur à l'historique
        const historyEntry = {
          timestamp: updateTime,
          type: isAutomatic ? "Automatique" : "Manuelle",
          updatesCount: 0,
          errorsCount: 1,
          message: `Erreur: ${errorData.error}`,
          updates: [],
        }
        setUpdateHistory((prev) => [historyEntry, ...prev.slice(0, 9)])

        if (!isAutomatic) {
          alert(`❌ Erreur lors de la mise à jour: ${errorData.error}`)
        }
      }
    } catch (error) {
      console.error("❌ Erreur lors de la mise à jour automatique:", error)

      // Ajouter l'erreur à l'historique
      const historyEntry = {
        timestamp: new Date(),
        type: isAutomatic ? "Automatique" : "Manuelle",
        updatesCount: 0,
        errorsCount: 1,
        message: `Erreur: ${error instanceof Error ? error.message : "Erreur inconnue"}`,
        updates: [],
      }
      setUpdateHistory((prev) => [historyEntry, ...prev.slice(0, 9)])

      if (!isAutomatic) {
        alert("❌ Erreur lors de la mise à jour automatique")
      }
    } finally {
      setAutoUpdateLoading(false)
    }
  }

  // Fonction pour obtenir le badge de statut avec indicateur d'inactivité
  const getStatusBadgeWithInactivity = useCallback(
    (pc: any) => {
      const status = determineStatus(pc)
      const statusUpdate = determineNewStatusByInactivity(pc)
      let badgeClass = ""
      let statusText = status

      // Ajouter un indicateur si une mise à jour est suggérée
      if (statusUpdate && pc.assignedUser) {
        statusText += " ⚠️"
      }

      switch (status) {
        case "Affecté":
          badgeClass = "bg-green-600 text-white"
          break
        case "Délégué":
          badgeClass = "bg-yellow-600 text-white"
          break
        case "Non affecté":
          badgeClass = "bg-red-600 text-white"
          break
        case "En congé":
          badgeClass = "bg-orange-600 text-white"
          break
        case "En transition":
          badgeClass = "bg-blue-600 text-white"
          break
        default:
          badgeClass = "bg-gray-500 text-white"
      }

      return <Badge className={badgeClass}>{statusText}</Badge>
    },
    [determineNewStatusByInactivity, determineStatus],
  )

  const formatLastActivityFromDate = useCallback((lastSeen: string) => {
    if (!lastSeen || lastSeen === "N/A") return "N/A"
    const now = new Date()
    const lastSeenDate = new Date(lastSeen)
    const diffMs = now.getTime() - lastSeenDate.getTime()
    const diffMinutes = Math.floor(diffMs / (1000 * 60))
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

    // if (diffMinutes < 1) return "À l'instant"
    if (diffMinutes < 60) return `${diffMinutes}min`
    if (diffHours < 24) return `${diffHours}h`
    return `${diffDays}j`
  }, [])

  // Fonction pour actualiser avec streaming
  const refresh = useCallback(() => {
    localStorage.removeItem("glpi_computers_fast")
    localStorage.removeItem("glpi_computers_complete")
    localStorage.removeItem("glpi_statuses")
    fetchStatuses()
    // Utiliser le streaming au lieu de fetchGlpiPcs
    startStream(apiMode)
  }, [fetchStatuses, startStream, apiMode])

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="bg-blue-600 shadow-lg relative z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-4">
              <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
                <Monitor className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-white">IT Asset Management</h1>
              </div>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <a
                  href="/dashboard"
                  className="flex items-center px-4 py-2 text-white hover:bg-blue-700 border border-red-500 rounded"
                >
                  <BarChart3 className="w-4 h-4 mr-2" />
                  Dashboard
                </a>
                <a
                  href="/assignments"
                  className="flex items-center px-4 py-2 text-blue-200 hover:bg-blue-700 border border-red-500 rounded"
                >
                  <CheckSquare className="w-4 h-4 mr-2" />
                  Assignments
                </a>
                <a
                  href="/users"
                  className="flex items-center px-4 py-2 text-blue-200 hover:bg-blue-700 border border-red-500 rounded"
                >
                  <Users className="w-4 h-4 mr-2" />
                  Users
                </a>
                <a
                  href="/inventory"
                  className="flex items-center px-4 py-2 text-blue-200 hover:bg-blue-700 border border-red-500 rounded"
                >
                  <Package className="w-4 h-4 mr-2" />
                  Inventory
                </a>
                <a
                  href="/managers"
                  className="flex items-center px-4 py-2 text-blue-200 hover:bg-blue-700 border border-red-500 rounded"
                >
                  <Shield className="w-4 h-4 mr-2" />
                  Managers
                </a>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-white">
                <Shield className="w-4 h-4" />
                <span className="text-sm font-medium">{user?.username}</span>
                <Badge className="bg-blue-800 text-blue-100">Admin</Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="border-white/20 text-white hover:bg-white/10 bg-transparent"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Déconnexion
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Barre de progression streaming */}
      <StreamingProgress progress={progress} loading={loading} mode={apiMode} />
      {/* {JSON.stringify(glpiPcs, null, 2)} */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Gestion des PC - Structure Utilisateur</h1>
              <p className="text-slate-400">
                Tableau de bord avec la même structure de données que la page utilisateur
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => switchMode(apiMode === "fast" ? "complete" : "fast")}
                className={`border-slate-600 text-slate-300 hover:bg-slate-700 bg-transparent ${apiMode === "fast" ? "border-green-500 text-green-400" : "border-blue-500 text-blue-400"
                  }`}
              >
                <Zap className="w-4 h-4 mr-2" />
                Mode: {apiMode === "fast" ? "RAPIDE" : "COMPLET"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setAutoUpdateEnabled(!autoUpdateEnabled)}
                className={`border-slate-600 text-slate-300 hover:bg-slate-700 bg-transparent ${autoUpdateEnabled ? "border-green-500 text-green-400" : "border-red-500 text-red-400"
                  }`}
              >
                {autoUpdateEnabled ? <Play className="w-4 h-4 mr-2" /> : <Pause className="w-4 h-4 mr-2" />}
                Auto: {autoUpdateEnabled ? "ON" : "OFF"}
              </Button>
              <Button
                variant="outline"
                onClick={() => performAutoStatusUpdate(false)}
                disabled={autoUpdateLoading || statuses.length === 0}
                className="border-slate-600 text-slate-300 hover:bg-slate-700 bg-transparent"
              >
                {autoUpdateLoading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Mise à jour manuelle
              </Button>
              <Button
                variant="outline"
                onClick={() => refresh()}
                disabled={loading}
                className="border-slate-600 text-slate-300 hover:bg-slate-700 bg-transparent"
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                Actualiser
              </Button>
            </div>
          </div>
        </div>

        {/* Informations sur la planification */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          {lastAutoUpdate && (
            <div className="bg-slate-800 p-3 rounded-lg border border-slate-700">
              <p className="text-slate-400 text-xs">Dernière mise à jour</p>
              <p className="text-white text-sm font-medium">{lastAutoUpdate.toLocaleString("fr-FR")}</p>
            </div>
          )}
          {nextUpdateTime && autoUpdateEnabled && (
            <div className="bg-slate-800 p-3 rounded-lg border border-slate-700">
              <p className="text-slate-400 text-xs">Prochaine mise à jour</p>
              <p className="text-green-400 text-sm font-medium">{nextUpdateTime.toLocaleString("fr-FR")}</p>
            </div>
          )}
          <div className="bg-slate-800 p-3 rounded-lg border border-slate-700">
            <p className="text-slate-400 text-xs">Source des données</p>
            <p className="text-green-400 text-sm font-medium">🟢 100% GLPI</p>
          </div>
          <div className="bg-slate-800 p-3 rounded-lg border border-slate-700">
            <p className="text-slate-400 text-xs">Performance</p>
            <p className="text-blue-400 text-sm font-medium">⚡ {apiMode === "fast" ? "Ultra-rapide" : "Complet"}</p>
          </div>
        </div>

        {/* Historique des mises à jour */}
        {updateHistory.length > 0 && (
          <div className="mt-4">
            <h3 className="text-white text-sm font-medium mb-2">Historique des mises à jour</h3>
            <div className="bg-slate-800 rounded-lg border border-slate-700 max-h-32 overflow-y-auto">
              {updateHistory.slice(0, 5).map((entry, index) => (
                <div key={index} className="p-2 border-b border-slate-700 last:border-b-0">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300 text-xs">
                      {entry.timestamp.toLocaleString("fr-FR")} - {entry.type}
                    </span>
                    <span className={`text-xs ${entry.updatesCount > 0 ? "text-green-400" : "text-slate-400"}`}>
                      {entry.updatesCount} mises à jour
                    </span>
                  </div>
                  <p className="text-slate-500 text-xs">{entry.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-4 bg-red-900/50 border border-red-700 rounded-lg">
            <p className="text-red-300 text-sm">
              <AlertTriangle className="w-4 h-4 inline mr-2" />
              Erreur de connexion à GLPI: {error}
            </p>
          </div>
        )}

        {statuses.length === 0 && (
          <div className="mt-4 p-4 bg-yellow-900/50 border border-yellow-700 rounded-lg">
            <p className="text-yellow-300 text-sm">
              <AlertTriangle className="w-4 h-4 inline mr-2" />
              ⚠️ Statuts GLPI non chargés - La mise à jour automatique est désactivée
            </p>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Total PC</p>
                <p className="text-3xl font-bold text-white">{stats.total}</p>
              </div>
              <Laptop className="w-12 h-12 text-blue-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Affectés</p>
                <p className="text-3xl font-bold text-white">{stats.assigned + stats.delegate}</p>

              </div>
              <CheckSquare className="w-12 h-12 text-green-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">En Transition</p>
                <p className="text-3xl font-bold text-white">{stats.transition}</p>
              </div>
              <Clock className="w-12 h-12 text-blue-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Non affectés</p>
                <p className="text-3xl font-bold text-white">{stats.unassigned}</p>
              </div>
              <AlertTriangle className="w-12 h-12 text-red-500" />
            </CardContent>
          </Card>
        </div>

        {/* Tabs for filtering */}
        <Tabs defaultValue="all" className="mb-6" onValueChange={setActiveTab}>
          <TabsList className="bg-slate-800 border border-slate-700 text-white">
            <TabsTrigger value="all" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Tous ({stats.total})
            </TabsTrigger>
            <TabsTrigger value="Affecté" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Affectés ({stats.assigned + stats.delegate})
            </TabsTrigger>

            <TabsTrigger
              value="En transition"
              className="data-[state=active]:bg-blue-600 data-[state=active]:text-white"
            >
              En Transition ({stats.transition})
            </TabsTrigger>
            <TabsTrigger value="Non affecté" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Non affectés ({stats.unassigned})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* PC List Table */}
        <Card className="bg-slate-800 border-slate-700">
          <CardHeader className="bg-slate-700">
            <div className="flex justify-between items-center">
              <CardTitle className="text-white flex items-center gap-2">
                <Laptop className="w-5 h-5" />
                Liste des PCs ({filteredUsers.length})
                {loading && <Loader2 className="w-4 h-4 animate-spin text-blue-400" />}
                <Badge className={`text-xs ${apiMode === "fast" ? "bg-green-600" : "bg-blue-600"} text-white`}>
                  100% GLPI {apiMode === "fast" ? "RAPIDE" : "COMPLET"}
                </Badge>
              </CardTitle>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Rechercher un PC..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-slate-600 border-slate-500 text-white placeholder:text-slate-400 w-64"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Table Header */}
            <div className="grid grid-cols-[1.5fr_1fr_1fr_2fr_1fr] gap-4 p-4 bg-blue-600 text-white text-sm font-medium">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4" />
                Nom du PC
              </div>
              <div className="flex items-center gap-2">
                <UserIcon className="w-4 h-4" />
                Propriétaire
              </div>
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4" />
                Statut
              </div>
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4" />
                Configuration (GLPI)
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Dernière activité
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-slate-700">
              {loading && glpiPcs.length === 0 ? (
                <div className="p-8 text-center text-slate-300 flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Streaming en cours...
                </div>
              ) : error ? (
                <div className="p-8 text-center text-red-400">Erreur: {error}</div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-slate-400">Aucun PC trouvé</div>
              ) : (
                filteredUsers.map((item, index) => {
                  const processorInfo = getProcessorInfo(item.components)
                  const memoryInfo = getMemoryInfo(item.components)
                  const firmwareInfo = getFirmwareInfo(item.components)
                  const statusUpdate = determineNewStatusByInactivity(item)

                  return (
                    <div
                      key={item.id || index}
                      className={`grid grid-cols-[1.5fr_1fr_1fr_2fr_1fr] gap-4 p-4 text-slate-300 hover:bg-slate-700 transition-colors animate-fade-in ${statusUpdate && item.assignedUser ? "bg-yellow-900/20 border-l-4 border-yellow-500" : ""
                        }`}
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div className="font-medium flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <Laptop className="w-4 h-4 text-slate-400" />
                          {displayValue(item.name)}
                          {statusUpdate && item.assignedUser && (
                            <Badge
                              variant="outline"
                              className="text-xs bg-yellow-900/50 border-yellow-600 text-yellow-300"
                            >
                              Mise à jour prévue
                            </Badge>
                          )}
                        </div>
                        {item.serial && <div className="text-xs text-slate-500">S/N: {item.serial}</div>}
                        {item.computermodels_id && (
                          <div className="text-xs text-slate-500">{displayValue(item.computermodels_id)}</div>
                        )}
                      </div>

                      <div>
                        {item.assignedUser ? (
                          <div className="flex flex-col">
                            <span className="font-medium">
                              {displayValue(item.assignedUser.firstname)} {displayValue(item.assignedUser.realname)}
                            </span>
                            <span className="text-xs text-slate-500">{displayValue(item.assignedUser.name)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-500">Non assigné</span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        {getStatusBadgeWithInactivity(item)}
                        {statusUpdate && item.assignedUser && (
                          <div className="text-xs text-yellow-400">→ {statusUpdate.newStatus}</div>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 text-sm">
                        <div className="flex items-center gap-1">
                          <MemoryStick className="w-3 h-3 text-slate-400" />
                          <span className="truncate">{memoryInfo}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Cpu className="w-3 h-3 text-slate-400" />
                          <span className="truncate">{processorInfo}</span>
                        </div>
                        <div className="text-xs text-slate-500 truncate">{firmwareInfo}</div>
                        {item.components?.harddrive && item.components.harddrive.length > 0 && (
                          <div className="flex items-center gap-1 text-xs text-slate-500">
                            <HardDrive className="w-3 h-3" />
                            {/* <span className="truncate">
                              {item.components.harddrive[0].details?.DeviceHardDrive?.designation ||
                                item.components.harddrive[0].name ||
                                "Disque dur"}
                            </span> */}
                          </div>
                        )}

                        {item.components?.graphiccard && item.components.graphiccard.length > 0 && (
                          <div className="flex items-center gap-1 text-xs text-slate-500">
                            <Monitor className="w-3 h-3" />
                            {/* <span className="truncate">
                              {item.components.graphiccard[0].details?.DeviceGraphicCard?.designation ||
                                item.components.graphiccard[0].name ||
                                "Carte graphique"}
                            </span> */}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1 text-sm">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Il y a {formatLastActivityFromDate(item.lastSeen)}
                        </div>
                        {statusUpdate && item.assignedUser && (
                          <div className="text-xs text-yellow-400">{statusUpdate.reason}</div>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
