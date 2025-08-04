"use client"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useInventoryStream } from "@/lib/hooks/use-inventory-stream" // Import du hook de streaming
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Package,
  Plus,
  Search,
  HardDrive,
  Monitor,
  Hash,
  CheckCircle,
  Users,
  Calendar,
  LogOut,
  Shield,
  AlertTriangle,
  Laptop,
  Printer,
  Wifi,
  Phone,
  Eye,
  MoreHorizontal,
  Edit,
  UserPlus,
  RefreshCw,
  Trash2,
  Download,
  TestTube,
  BarChart3,
  CheckSquare,
  Settings,
  Tag,
} from "lucide-react"
import { toast } from "sonner" // Remplacement des alertes par toasts

interface GLPI_InventoryItem {
  id: number
  name: string
  type: string
  brand?: string
  model?: string
  serial?: string
  otherserial?: string
  status: string
  date_mod: string
  date_creation: string
  locations_id?: number
  states_id?: number
  manufacturers_id?: string
  assignedUser?: { id: number; name: string; firstname?: string; realname?: string } | null
}

export default function InventoryPage() {
  const [user, setUser] = useState<any>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [users, setUsers] = useState<any[]>([])
  const [statuses, setStatuses] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState("all")
  const [selectedItem, setSelectedItem] = useState<GLPI_InventoryItem | null>(null)
  const [showAssignDialog, setShowAssignDialog] = useState(false)
  const [showStatusDialog, setShowStatusDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [assignedUserId, setAssignedUserId] = useState("")
  const [newStatus, setNewStatus] = useState("")
  const [editForm, setEditForm] = useState({
    name: "",
    serial: "",
    notes: "",
  })

  // Utilisation du hook de streaming adapté pour GLPI
  const {
    inventoryItems,
    loading,
    error,
    streamProgress = { current: 0, total: 0, currentType: "", isComplete: false },
    fetchInventoryStream,
  } = useInventoryStream()

  const router = useRouter()

  useEffect(() => {
    const userData = localStorage.getItem("user")
    if (!userData) router.push("/")
    else setUser(JSON.parse(userData))
    fetchInventoryStream() // Remplace fetchInventoryData()
    fetchUsers()
    fetchStatuses()
  }, [router])

  const fetchUsers = async () => {
    try {
      const response = await fetch("/api/users")
      if (response.ok) setUsers((await response.json()).users || [])
    } catch (error) {
      toast.error("Erreur lors du chargement des utilisateurs")
    }
  }

  const fetchStatuses = async () => {
    try {
      const response = await fetch("/api/statuses")
      if (response.ok) {
        setStatuses((await response.json()).statuses || [])
      }
    } catch (error) {
      toast.error("Erreur lors du chargement des statuts")
    }
  }

  // Fonctions utilitaires
  const testGLPIConnection = async () => {
    try {
      const response = await fetch("/api/glpi/test")
      const data = await response.json()
      if (data.success) {
        toast.success(
          `Connexion GLPI réussie!\n\nOrdinateurs: ${data.data.computersCount}\nUtilisateurs: ${data.data.usersCount}`,
        )
      } else {
        toast.error(`Erreur de connexion GLPI:\n${data.error}`)
      }
    } catch (error) {
      toast.error(`Erreur lors du test: ${error instanceof Error ? error.message : "Erreur inconnue"}`)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem("user")
    router.push("/")
  }

  const exportToCSV = () => {
    const headers = ["Type", "Nom", "Marque", "Modèle", "Série", "Statut", "Utilisateur", "Date MAJ"]
    const csvContent = [
      headers.join(","),
      ...finalFilteredItems.map((item) =>
        [
          item.type,
          item.name,
          item.brand || "",
          item.model || "",
          item.serial || "",
          item.status,
          item.assignedUser ? `${item.assignedUser.firstname || ""} ${item.assignedUser.realname || ""}`.trim() : "",
          formatDate(item.date_mod),
        ].join(","),
      ),
    ].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `inventaire_glpi_${new Date().toISOString().split("T")[0]}.csv`
    a.click()
  }

  const getStatusBadge = (status: string) => {
    const statusLower = status.toLowerCase()
    if (statusLower.includes("non affecté") || statusLower.includes("disponible") || statusLower.includes("expiré") || statusLower === "n/a") {
      return <Badge className="bg-green-600 text-white">En Stock</Badge>
    } else if (statusLower === "affecté" || statusLower.includes("assigned")) {
      return <Badge className="bg-blue-600 text-white">Affecté</Badge>
    } else if (statusLower.includes("délégué")) {
      return <Badge className="bg-purple-600 text-white">Délégué</Badge>
    } else if (statusLower.includes("en congé")) {
      return <Badge className="bg-cyan-600 text-white">En Congé</Badge>
    } else if (statusLower.includes("en transition")) {
      return <Badge className="bg-orange-600 text-white">En Transition</Badge>
    } else if (statusLower.includes("maintenance")) {
      return <Badge className="bg-yellow-600 text-white">Maintenance</Badge>
    } else if (statusLower.includes("hors service")) {
      return <Badge className="bg-red-600 text-white">Hors Service</Badge>
    } else {
      return <Badge variant="outline">{status || "Inconnu"}</Badge>
    }
  }

  const getTypeIcon = (type: string) => {
    const typeLower = type.toLowerCase()
    if (typeLower.includes("computer") || typeLower.includes("ordinateur")) {
      return <Laptop className="w-4 h-4" />
    } else if (typeLower.includes("monitor") || typeLower.includes("écran")) {
      return <Monitor className="w-4 h-4" />
    } else if (typeLower.includes("printer") || typeLower.includes("imprimante")) {
      return <Printer className="w-4 h-4" />
    } else if (typeLower.includes("network") || typeLower.includes("réseau")) {
      return <Wifi className="w-4 h-4" />
    } else if (typeLower.includes("phone") || typeLower.includes("téléphone")) {
      return <Phone className="w-4 h-4" />
    } else {
      return <Package className="w-4 h-4" />
    }
  }

  const countByType = (type: string) => {
    if (type === "all") return inventoryItems.length
    return inventoryItems.filter((item) => item.type.toLowerCase().includes(type.toLowerCase())).length
  }

  const countByStatus = (targetStatus: string) => {
    const normalized = targetStatus.trim().toLowerCase()
    return inventoryItems.filter((item) => item.status?.trim().toLowerCase() === normalized).length
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("fr-FR")
  }

  const openAssignDialog = (item: GLPI_InventoryItem) => {
    setSelectedItem(item)
    setShowAssignDialog(true)
  }

  const openStatusDialog = (item: GLPI_InventoryItem) => {
    setSelectedItem(item)
    setNewStatus(item.status)
    setShowStatusDialog(true)
  }

  const openEditDialog = (item: GLPI_InventoryItem) => {
    setSelectedItem(item)
    setEditForm({
      name: item.name,
      serial: item.serial || "",
      notes: "",
    })
    setShowEditDialog(true)
  }

  const handleDelete = async (item: GLPI_InventoryItem) => {
    if (!confirm("Êtes-vous sûr de vouloir supprimer cet équipement ?")) return
    try {
      const response = await fetch(`/api/inventory/${item.id}?type=${item.type}`, {
        method: "DELETE",
      })
      if (response.ok) {
        await fetchInventoryStream()
        toast.success("Équipement supprimé avec succès")
      } else {
        const errorData = await response.json()
        toast.error(`Erreur lors de la suppression: ${errorData.error}`)
      }
    } catch (error) {
      toast.error("Erreur lors de la suppression")
    }
  }

  const handleEdit = async () => {
    if (!selectedItem) return
    try {
      const response = await fetch(`/api/inventory/${selectedItem.id}?type=${selectedItem.type}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      })
      if (response.ok) {
        await fetchInventoryStream()
        setShowEditDialog(false)
        setSelectedItem(null)
        toast.success("Équipement modifié avec succès")
      } else {
        const errorData = await response.json()
        toast.error(`Erreur lors de la modification: ${errorData.error}`)
      }
    } catch (error) {
      toast.error("Erreur lors de la modification")
    }
  }

  const handleStatusChange = async () => {
    if (!selectedItem || !newStatus) return
    try {
      const response = await fetch(`/api/inventory/${selectedItem.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newStatus,
          itemType: selectedItem.type,
        }),
      })
      if (response.ok) {
        await fetchInventoryStream()
        setShowStatusDialog(false)
        setNewStatus("")
        setSelectedItem(null)
        toast.success("Statut modifié avec succès")
      } else {
        const errorData = await response.json()
        toast.error(`Erreur lors du changement de statut: ${errorData.error}`)
      }
    } catch (error) {
      toast.error("Erreur lors du changement de statut")
    }
  }

  // Filtres optimisés avec useMemo
  const filteredItems = useMemo(() => {
    const term = searchTerm.toLowerCase()
    return inventoryItems.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.type.toLowerCase().includes(term) ||
        (item.serial?.toLowerCase() || "").includes(term),
    )
  }, [inventoryItems, searchTerm])

  const tabFilteredItems = useMemo(
    () =>
      activeTab === "all"
        ? filteredItems
        : filteredItems.filter((item) => item.type.toLowerCase().includes(activeTab.toLowerCase())),
    [filteredItems, activeTab],
  )

  const finalFilteredItems = tabFilteredItems

  // Fonctions modifiées pour utiliser le streaming
  const handleAssignUser = async () => {
    if (!selectedItem) return
    try {
      const response = await fetch(`/api/inventory/${selectedItem.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: assignedUserId, itemType: selectedItem.type }),
      })
      if (!response.ok) throw new Error(await response.text())
      toast.success("Assignation réussie")
      fetchInventoryStream() // Rafraîchissement via streaming
    } catch (error) {
      toast.error("Échec de l'assignation")
    } finally {
      setShowAssignDialog(false)
    }
  }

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
                {/* <p className="text-xs text-blue-200">Connecté à GLPI - Données 100% GLPI</p> */}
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Ajout de la progress bar */}
        {loading && streamProgress && (
          <div className="mb-4 bg-slate-800 rounded-lg p-4">
            <div
              className="h-2 bg-blue-500 rounded-full"
              style={{
                width: `${streamProgress.total > 0 ? (streamProgress.current / streamProgress.total) * 100 : 0}%`,
              }}
            />
            <p className="text-slate-400 mt-2">
              Chargement {streamProgress.currentType || "données"} ({streamProgress.current || 0}/
              {streamProgress.total || 0})
            </p>
          </div>
        )}

        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <Package className="w-8 h-8 text-white" />
            <div>
              <h1 className="text-3xl font-bold text-white">Inventaire GLPI</h1>
              <p className="text-slate-400">Gestion complète des équipements depuis GLPI</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={exportToCSV}
              className="border-slate-600 text-slate-300 hover:bg-slate-700 bg-transparent"
            >
              <Download className="w-4 h-4 mr-2" />
              Exporter CSV
            </Button>
            <Button asChild className="bg-blue-600 hover:bg-blue-700">
              <a
                href={`${process.env.NEXT_PUBLIC_GLPI_URL?.replace("/apirest.php/", "")}/front/dashboard_assets.php`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Plus className="w-4 h-4 mr-2" />
                Ajouter dans GLPI
              </a>
            </Button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900/50 border border-red-700 rounded-lg">
            <p className="text-red-300 text-sm">
              <AlertTriangle className="w-4 h-4 inline mr-2" />
              {error}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchInventoryStream}
              className="mt-2 border-red-600 text-red-300 hover:bg-red-900/20 bg-transparent"
            >
              Réessayer
            </Button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Total Équipements</p>
                <p className="text-3xl font-bold text-white">{inventoryItems.length}</p>
              </div>
              <Package className="w-12 h-12 text-blue-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">En Stock</p>
                <p className="text-3xl font-bold text-white">
                  {countByStatus("Non affecté") + countByStatus("N/A") + countByStatus("En stock")}
                </p>
              </div>
              <CheckCircle className="w-12 h-12 text-green-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Affectés</p>
                <p className="text-3xl font-bold text-white">
                  {countByStatus("affecté") +
                    countByStatus("délégué") +
                    countByStatus("En congé") +
                    countByStatus("en transition")}
                </p>
              </div>
              <Users className="w-12 h-12 text-blue-500" />
            </CardContent>
          </Card>
          <Card className="bg-slate-800 border-slate-700">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Maintenance</p>
                <p className="text-3xl font-bold text-white">{countByStatus("en maintenance")}</p>
              </div>
              <Settings className="w-12 h-12 text-yellow-500" />
            </CardContent>
          </Card>
        </div>

        {/* Tabs for filtering by type */}
        <Tabs defaultValue="all" className="mb-6" onValueChange={setActiveTab}>
          <TabsList className="bg-slate-800 border border-slate-700 text-white">
            <TabsTrigger value="all" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Tous ({countByType("all")})
            </TabsTrigger>
            <TabsTrigger value="computer" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Ordinateurs ({countByType("computer")})
            </TabsTrigger>
            <TabsTrigger value="monitor" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Écrans ({countByType("monitor")})
            </TabsTrigger>
            <TabsTrigger value="printer" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Imprimantes ({countByType("printer")})
            </TabsTrigger>
            <TabsTrigger value="network" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              Réseau ({countByType("network")})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Inventory Table */}
        <Card className="bg-slate-800 border-slate-700">
          <CardHeader className="bg-slate-700">
            <div className="flex justify-between items-center">
              <CardTitle className="text-white flex items-center gap-2">
                <Package className="w-5 h-5" />
                Inventaire GLPI ({finalFilteredItems.length})
              </CardTitle>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Rechercher dans l'inventaire..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-slate-600 border-slate-500 text-white placeholder:text-slate-400 w-64"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Table Header */}
            <div className="grid grid-cols-[1fr_1fr_1.5fr_1fr_1fr_1fr_1fr_0.8fr] gap-4 p-4 bg-blue-600 text-white text-sm font-medium">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4" />
                TYPE
              </div>
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4" />
                NOM
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4" />
                MARQUE/MODÈLE
              </div>
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4" />
                SÉRIE
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4" />
                STATUT
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                UTILISATEUR
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                DATE MAJ
              </div>
              <div>ACTIONS</div>
            </div>
            {/* Table Body */}
            <div className="divide-y divide-slate-700">
              {finalFilteredItems.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  {loading ? "Chargement depuis GLPI..." : "Aucun élément d'inventaire trouvé"}
                </div>
              ) : (
                finalFilteredItems.map((item, index) => (
                  <div
                    key={`${item.type}-${item.id}-${index}`}
                    className="grid grid-cols-[1fr_1fr_1.5fr_1fr_1fr_1fr_1fr_0.8fr] gap-4 p-4 text-slate-300 hover:bg-slate-700 transition-colors"
                  >
                    <div className="flex items-center gap-2 font-medium">
                      {getTypeIcon(item.type)}
                      {item.type}
                    </div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-sm">
                      <div>{item.brand || item.manufacturers_id || "N/A"}</div>
                      {item.model && <div className="text-xs text-slate-500">{item.model}</div>}
                    </div>
                    <div className="font-mono text-sm">{item.serial || item.otherserial || "N/A"}</div>
                    <div>{getStatusBadge(item.status)}</div>
                    <div>
                      {item.assignedUser ? (
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {item.assignedUser.firstname && item.assignedUser.realname
                              ? `${item.assignedUser.firstname} ${item.assignedUser.realname}`
                              : item.assignedUser.name}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">Non assigné</span>
                      )}
                    </div>
                    <div className="text-sm">{formatDate(item.date_mod)}</div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-blue-400 hover:text-blue-300 p-1"
                        onClick={() =>
                          router.push(`/inventory/${item.type.toLowerCase()}/${item.id}?type=${item.type}`)
                        }
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="text-slate-400 hover:text-slate-300 p-1">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-slate-800 border-slate-700">
                          <DropdownMenuItem
                            onClick={() => openEditDialog(item)}
                            className="text-slate-300 hover:bg-slate-700"
                          >
                            <Edit className="w-4 h-4 mr-2" />
                            Modifier
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => openAssignDialog(item)}
                            className="text-slate-300 hover:bg-slate-700"
                          >
                            <UserPlus className="w-4 h-4 mr-2" />
                            Assigner
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => openStatusDialog(item)}
                            className="text-slate-300 hover:bg-slate-700"
                          >
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Changer statut
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-slate-700" />
                          <DropdownMenuItem
                            onClick={() => handleDelete(item)}
                            className="text-red-400 hover:bg-red-900/20"
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Supprimer
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Assign User Dialog */}
      <Dialog open={showAssignDialog} onOpenChange={setShowAssignDialog}>
        <DialogContent className="bg-slate-800 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle>Assigner un utilisateur</DialogTitle>
            <DialogDescription className="text-slate-400">
              Assigner l'équipement "{selectedItem?.name}" à un utilisateur dans GLPI
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="user-select">Utilisateur</Label>
              <div>
                <Label htmlFor="user-select">Utilisateur</Label>
                <Select value={assignedUserId} onValueChange={setAssignedUserId}>
                  <SelectTrigger className="bg-slate-700 border-slate-600">
                    <SelectValue placeholder="Sélectionner un utilisateur" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700 max-h-48 overflow-y-auto">
                    <SelectItem value="0">
                      <span className="text-red-400">🚫 Aucun (Désaffecter)</span>
                    </SelectItem>
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id.toString()}>
                        {user.firstname && user.realname ? `${user.firstname} ${user.realname}` : user.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAssignDialog(false)}>
              Annuler
            </Button>
            <Button onClick={handleAssignUser} className="bg-blue-600 hover:bg-blue-700">
              Assigner dans GLPI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Status Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent className="bg-slate-800 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle>Changer le statut</DialogTitle>
            <DialogDescription className="text-slate-400">
              Modifier le statut de l'équipement "{selectedItem?.name}" dans GLPI
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="status-select">Nouveau statut</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger className="bg-slate-700 border-slate-600">
                  <SelectValue placeholder="Sélectionner un statut" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {statuses.length === 0 ? (
                    <SelectItem value="loading" disabled>
                      Chargement des statuts...
                    </SelectItem>
                  ) : (
                    statuses.map((status) => (
                      <SelectItem key={status.id} value={status.id.toString()}>
                        {status.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {/* Debug info */}
              <p className="text-xs text-slate-500 mt-1">{statuses.length} statuts disponibles</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowStatusDialog(false)}>
              Annuler
            </Button>
            <Button onClick={handleStatusChange} className="bg-blue-600 hover:bg-blue-700">
              Modifier dans GLPI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-2xl">
          <DialogHeader>
            <DialogTitle>Modifier l'équipement</DialogTitle>
            <DialogDescription className="text-slate-400">
              Modifier les informations de l'équipement "{selectedItem?.name}" dans GLPI
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Nom</Label>
                <Input
                  id="name"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="bg-slate-700 border-slate-600"
                />
              </div>
              <div>
                <Label htmlFor="serial">Numéro de série</Label>
                <Input
                  id="serial"
                  value={editForm.serial}
                  onChange={(e) => setEditForm({ ...editForm, serial: e.target.value })}
                  className="bg-slate-700 border-slate-600"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="notes">Notes/Commentaires</Label>
              <Textarea
                id="notes"
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="bg-slate-700 border-slate-600"
                rows={3}
                placeholder="Commentaires à ajouter dans GLPI..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditDialog(false)}>
              Annuler
            </Button>
            <Button onClick={handleEdit} className="bg-blue-600 hover:bg-blue-700">
              Sauvegarder dans GLPI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
