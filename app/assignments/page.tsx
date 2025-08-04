"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  CheckSquare,
  Download,
  Plus,
  Search,
  Users,
  HardDrive,
  Monitor,
  Settings,
  Wrench,
  Calendar,
  User,
  LogOut,
  Shield,
  Package,
  BarChart3,
  Loader2,
  AlertTriangle,
  Trash2,
  Edit,
  RefreshCw,
  XCircle,
} from "lucide-react"
import { useAssignmentsStream } from "@/lib/hooks/use-assignments-stream"
import { AssignmentsStreamingProgress } from "@/components/ui/assignments-streaming-progress"

interface Assignment {
  id: number
  user: string
  department: string
  pc: string
  configuration: string
  accessories: string
  date: string
  createdBy: string
  selected?: boolean
  computerId?: number
  userId?: number
}

interface Computer {
  id: number
  name: string
  serial?: string
  status: string
  assignedUser?: any
}

interface GLPIUser {
  id: number
  name: string
  firstname?: string
  realname?: string
  email?: string
}

export default function AssignmentsPage() {
  const [user, setUser] = useState<any>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(false)
  const [usersLoading, setUsersLoading] = useState(false)
  const [computersLoading, setComputersLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState<number | null>(null)

  // États pour les assets utilisateurs
  const [assetsLoading, setAssetsLoading] = useState(false)

  // Dialog states pour la suppression
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [assignmentToDelete, setAssignmentToDelete] = useState<Assignment | null>(null)
  const [deleteReason, setDeleteReason] = useState("")

  // États pour l'édition
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [assignmentToEdit, setAssignmentToEdit] = useState<Assignment | null>(null)
  const [editAssignment, setEditAssignment] = useState({
    userId: "",
    computerId: "",
    department: "",
    accessories: "",
    comment: "",
  })

  // Form state pour nouvel assignement
  const [newAssignment, setNewAssignment] = useState({
    userId: "",
    computerId: "",
    department: "",
    accessories: "",
    comment: "",
  })

  // Hook de streaming pour les assignments
  const {
    assignments,
    computers,
    users,
    userAssetsMap,
    loading: streamLoading,
    error: streamError,
    streamProgress = { current: 0, total: 0, currentType: "", isComplete: false },
    fetchAssignmentsStream,
  } = useAssignmentsStream()

  const router = useRouter()

  const [localAssignments, setLocalAssignments] = useState<Assignment[]>([])

  // Synchroniser les assignments du stream avec l'état local
  useEffect(() => {
    setLocalAssignments(assignments.map((a) => ({ ...a, selected: false })))
  }, [assignments])

  useEffect(() => {
    const userData = localStorage.getItem("user")
    if (!userData) {
      router.push("/")
      return
    }
    setUser(JSON.parse(userData))
    fetchData() // Utiliser le streaming par défaut
  }, [router])

  const fetchData = async () => {
    // Utiliser le streaming par défaut
    setError(null)
    await fetchAssignmentsStream()
  }

  // Fonction pour recharger uniquement les utilisateurs
  const fetchUsers = async () => {
    setUsersLoading(true)
    try {
      console.log("🔄 Rechargement des utilisateurs...")
      const response = await fetch("/api/glpi/users")
      if (response.ok) {
        const data = await response.json()
        console.log("👥 Utilisateurs rechargés:", data)
        if (data.success && data.users) {
          console.log("✅ Utilisateurs mis à jour:", data.users.length)
        } else {
          console.warn("⚠️ Pas d'utilisateurs dans la réponse de rechargement")
        }
      } else {
        console.error("❌ Erreur rechargement utilisateurs:", response.status)
        const errorText = await response.text()
        console.error("Détails:", errorText)
      }
    } catch (error) {
      console.error("💥 Erreur rechargement utilisateurs:", error)
    } finally {
      setUsersLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem("user")
    router.push("/")
  }

  // Fonction pour télécharger les assignements sélectionnés
  const handleDownloadSelected = async () => {
    setIsDownloading(true)
    try {
      const selectedAssignments = localAssignments.filter((a) => a.selected)
      if (selectedAssignments.length === 0) {
        alert("Veuillez sélectionner au moins un assignement à télécharger")
        return
      }

      const csvHeaders = ["ID", "Utilisateur", "Département", "PC", "Configuration", "Accessoires", "Date", "Créé par"]
      const csvContent = [
        csvHeaders.join(","),
        ...selectedAssignments.map((assignment) =>
          [
            assignment.id,
            `"${assignment.user}"`,
            `"${assignment.department}"`,
            `"${assignment.pc}"`,
            `"${assignment.configuration}"`,
            `"${assignment.accessories}"`,
            assignment.date,
            `"${assignment.createdBy}"`,
          ].join(","),
        ),
      ].join("\n")

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)
      link.setAttribute("href", url)
      link.setAttribute("download", `assignments_${new Date().toISOString().split("T")[0]}.csv`)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (error) {
      console.error("Erreur lors du téléchargement:", error)
      alert("Erreur lors du téléchargement")
    } finally {
      setIsDownloading(false)
    }
  }

  // Fonction pour créer un nouvel assignement dans GLPI
  const handleCreateAssignment = async () => {
    if (!newAssignment.userId || !newAssignment.computerId) {
      alert("Veuillez sélectionner un utilisateur et un ordinateur")
      return
    }

    setLoading(true)
    try {
      console.log("🔄 Création assignement:", newAssignment)
      const response = await fetch("/api/glpi/assign-computer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: Number.parseInt(newAssignment.userId),
          computerId: Number.parseInt(newAssignment.computerId),
          accessories: newAssignment.accessories,
          comment: newAssignment.comment,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        if (result.success) {
          alert("Assignement créé avec succès!")
          setIsDialogOpen(false)
          setNewAssignment({
            userId: "",
            computerId: "",
            department: "",
            accessories: "",
            comment: "",
          })
          // Recharger les données via streaming
          fetchData()
        } else {
          alert(`Erreur: ${result.error}`)
        }
      } else {
        const errorText = await response.text()
        console.error("Erreur création assignement:", errorText)
        alert("Erreur lors de la création de l'assignement")
      }
    } catch (error) {
      console.error("Erreur:", error)
      alert("Erreur lors de la création de l'assignement")
    } finally {
      setLoading(false)
    }
  }

  // Fonction pour ouvrir le dialog de suppression
  const handleDeleteClick = (assignment: Assignment) => {
    setAssignmentToDelete(assignment)
    setDeleteReason("")
    setDeleteDialogOpen(true)
  }

  // Fonction pour supprimer un assignement
  const handleDeleteAssignment = async () => {
    if (!assignmentToDelete?.computerId) {
      alert("Erreur: ID de l'ordinateur manquant")
      return
    }

    setDeleteLoading(assignmentToDelete.id)
    try {
      const response = await fetch("/api/glpi/unassign-computer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          computerId: assignmentToDelete.computerId,
          reason: deleteReason,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        if (result.success) {
          alert("Assignement supprimé avec succès!")
          setDeleteDialogOpen(false)
          setAssignmentToDelete(null)
          setDeleteReason("")
          fetchData()
        } else {
          alert(`Erreur: ${result.error}`)
        }
      } else {
        alert("Erreur lors de la suppression de l'assignement")
      }
    } catch (error) {
      console.error("Erreur:", error)
      alert("Erreur lors de la suppression de l'assignement")
    } finally {
      setDeleteLoading(null)
    }
  }

  // Fonction pour ouvrir le dialog d'édition
  const handleEditClick = (assignment: Assignment) => {
    setAssignmentToEdit(assignment)
    setEditAssignment({
      userId: "", // On ne peut pas changer l'utilisateur facilement
      computerId: assignment.computerId?.toString() || "",
      department: assignment.department,
      accessories: assignment.accessories,
      comment: "", // Nouveau commentaire
    })
    setEditDialogOpen(true)
  }

  // Fonction pour sauvegarder les modifications
  const handleUpdateAssignment = async () => {
    if (!assignmentToEdit?.computerId) {
      alert("Erreur: ID de l'ordinateur manquant")
      return
    }

    setLoading(true)
    try {
      console.log("🔄 Mise à jour assignement:", editAssignment)
      const response = await fetch("/api/glpi/assign-computer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: assignmentToEdit.computerId, // Garder le même utilisateur
          computerId: Number.parseInt(editAssignment.computerId),
          department: editAssignment.department,
          accessories: editAssignment.accessories,
          comment: `MODIFICATION: ${editAssignment.comment}`,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        if (result.success) {
          alert("Assignement modifié avec succès!")
          setEditDialogOpen(false)
          setAssignmentToEdit(null)
          setEditAssignment({
            userId: "",
            computerId: "",
            department: "",
            accessories: "",
            comment: "",
          })
          fetchData()
        } else {
          alert(`Erreur: ${result.error}`)
        }
      } else {
        alert("Erreur lors de la modification de l'assignement")
      }
    } catch (error) {
      console.error("Erreur:", error)
      alert("Erreur lors de la modification de l'assignement")
    } finally {
      setLoading(false)
    }
  }

  // Fonction pour sélectionner/désélectionner un assignement
  const toggleAssignmentSelection = (id: number) => {
    setLocalAssignments((prev) =>
      prev.map((assignment) => (assignment.id === id ? { ...assignment, selected: !assignment.selected } : assignment)),
    )
  }

  // Fonction pour sélectionner/désélectionner tous les assignements
  const toggleSelectAll = () => {
    const allSelected = localAssignments.every((a) => a.selected)
    setLocalAssignments((prev) => prev.map((assignment) => ({ ...assignment, selected: !allSelected })))
  }

  const filteredAssignments = localAssignments.filter(
    (assignment) =>
      assignment.user.toLowerCase().includes(searchTerm.toLowerCase()) ||
      assignment.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
      assignment.pc.toLowerCase().includes(searchTerm.toLowerCase()),
  )

  const availableComputers = computers.filter((comp) => !comp.assignedUser)
  const selectedCount = localAssignments.filter((a) => a.selected).length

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
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <CheckSquare className="w-8 h-8 text-white" />
            <div>
              <h1 className="text-3xl font-bold text-white">Assignments</h1>
              {selectedCount > 0 && (
                <p className="text-slate-400 text-sm">{selectedCount} assignement(s) sélectionné(s)</p>
              )}
              <div className="flex items-center gap-4 mt-2 text-sm text-slate-400">
                <span>👥 Utilisateurs: {users.length}</span>
                <span>💻 Ordinateurs: {computers.length}</span>
                <span>📋 Assignements: {localAssignments.length}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              disabled={streamLoading}
              className="text-white border-slate-600 hover:bg-slate-700 bg-transparent"
            >
              {streamLoading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              Actualiser
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={handleDownloadSelected}
              disabled={isDownloading || selectedCount === 0}
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              Download Selected ({selectedCount})
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-blue-600 hover:bg-blue-700">
                  <Plus className="w-4 h-4 mr-2" />
                  New Assignment
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-md">
                <DialogHeader>
                  <DialogTitle className="text-white">Nouvel Assignement</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {/* Section debug info */}
                  <div className="p-3 bg-slate-700 rounded-lg text-xs">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-slate-300">État des données:</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={fetchUsers}
                        disabled={usersLoading}
                        className="h-6 px-2 text-xs"
                      >
                        {usersLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                      </Button>
                    </div>
                    <div className="space-y-1 text-slate-400">
                      <div>👥 Utilisateurs chargés: {users.length}</div>
                      <div>💻 Ordinateurs disponibles: {availableComputers.length}</div>
                      {users.length === 0 && <div className="text-yellow-400">⚠️ Aucun utilisateur trouvé</div>}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="user" className="text-white">
                      Utilisateur
                    </Label>
                    <Select
                      value={newAssignment.userId}
                      onValueChange={(value) => setNewAssignment((prev) => ({ ...prev, userId: value }))}
                    >
                      <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                        <SelectValue
                          placeholder={
                            users.length === 0 ? "Aucun utilisateur disponible" : "Sélectionner un utilisateur"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-700 border-slate-600">
                        {users.length === 0 ? (
                          <SelectItem value="no-users" disabled className="text-slate-500">
                            Aucun utilisateur trouvé
                          </SelectItem>
                        ) : (
                          users.map((user) => (
                            <SelectItem key={user.id} value={user.id.toString()} className="text-white">
                              {user.firstname && user.realname
                                ? `${user.firstname} ${user.realname}`
                                : user.name || `User ${user.id}`}
                              {user.email && <span className="text-slate-400 text-xs ml-2">({user.email})</span>}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="computer" className="text-white">
                      Ordinateur
                    </Label>
                    <Select
                      value={newAssignment.computerId}
                      onValueChange={(value) => setNewAssignment((prev) => ({ ...prev, computerId: value }))}
                    >
                      <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                        <SelectValue
                          placeholder={
                            availableComputers.length === 0
                              ? "Aucun ordinateur disponible"
                              : "Sélectionner un ordinateur"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-700 border-slate-600">
                        {availableComputers.length === 0 ? (
                          <SelectItem value="no-computers" disabled className="text-slate-500">
                            Aucun ordinateur disponible
                          </SelectItem>
                        ) : (
                          availableComputers.map((computer) => (
                            <SelectItem key={computer.id} value={computer.id.toString()} className="text-white">
                              {computer.name}
                              {computer.serial && (
                                <span className="text-slate-400 text-xs ml-2">({computer.serial})</span>
                              )}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    {/* <Label htmlFor="accessories" className="text-white">
                      Accessoires
                    </Label>
                    <Input
                      id="accessories"
                      value={newAssignment.accessories}
                      onChange={(e) => setNewAssignment((prev) => ({ ...prev, accessories: e.target.value }))}
                      className="bg-slate-700 border-slate-600 text-white"
                      placeholder="Ex: Clavier, Souris, Écran..."
                    /> */}
                  </div>
                  <div>
                    <Label htmlFor="comment" className="text-white">
                      Commentaire
                    </Label>
                    <Textarea
                      id="comment"
                      value={newAssignment.comment}
                      onChange={(e) => setNewAssignment((prev) => ({ ...prev, comment: e.target.value }))}
                      className="bg-slate-700 border-slate-600 text-white"
                      placeholder="Commentaire optionnel..."
                      rows={3}
                    />
                  </div>
                  <div className="flex gap-2 pt-4">
                    <Button
                      onClick={handleCreateAssignment}
                      disabled={loading || users.length === 0 || availableComputers.length === 0}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                      Créer
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setIsDialogOpen(false)}
                      className="flex-1 border-slate-600 text-white hover:bg-slate-700"
                    >
                      Annuler
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {(error || streamError) && (
          <div className="mb-6 p-4 bg-red-900/50 border border-red-700 rounded-lg">
            <p className="text-red-300 text-sm">
              <AlertTriangle className="w-4 h-4 inline mr-2" />
              {error || streamError}
            </p>
          </div>
        )}

        {/* Barre de progression du streaming */}
        {(streamLoading || streamProgress.current > 0) && (
          <AssignmentsStreamingProgress
            current={streamProgress.current}
            total={streamProgress.total}
            currentType={streamProgress.currentType}
            isComplete={streamProgress.isComplete}
            assignmentCount={localAssignments.length}
          />
        )}

        {/* Indicateur de streaming en cours si des assignments sont déjà affichés */}
        {streamLoading && localAssignments.length > 0 && (
          <div className="mb-4 p-2 bg-blue-900/20 border border-blue-700 rounded-lg flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
            <span className="text-blue-300 text-sm">
              Récupération des assets en cours... ({localAssignments.length} assignments affichés)
            </span>
          </div>
        )}

        {/* Assignments Table */}
        <Card className="bg-slate-800 border-slate-700">
          <CardHeader className="bg-slate-700">
            <div className="flex justify-between items-center">
              <CardTitle className="text-white flex items-center gap-2">
                <CheckSquare className="w-5 h-5" />
                Current Assignments ({filteredAssignments.length})
              </CardTitle>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search assignments..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-slate-600 border-slate-500 text-white placeholder:text-slate-400 w-64"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Table Header */}
            <div className="grid grid-cols-9 gap-4 p-4 bg-blue-600 text-white text-sm font-medium">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={localAssignments.length > 0 && localAssignments.every((a) => a.selected)}
                  onCheckedChange={toggleSelectAll}
                  className="border-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4" />
                USER
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4" />
                DEPARTMENT
              </div>
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4" />
                PC
              </div>
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4" />
                CONFIGURATION
              </div>
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4" />
                ACCESSORIES
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                DATE
              </div>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4" />
                CREATED BY
              </div>
              <div>ACTIONS</div>
            </div>
            {/* Table Body */}
            <div className="divide-y divide-slate-700">
              {streamLoading && localAssignments.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                  Chargement streaming...
                </div>
              ) : error || streamError ? (
                <div className="p-8 text-center text-red-400 flex items-center justify-center gap-2">
                  <XCircle className="w-5 h-5" /> Error: {error || streamError}
                </div>
              ) : filteredAssignments.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  {streamLoading ? "Recherche d'assignments..." : "Aucune affectation trouvée"}
                </div>
              ) : (
                filteredAssignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className="grid grid-cols-9 gap-4 p-4 text-slate-300 hover:bg-slate-700 transition-colors"
                  >
                    <div className="flex items-center">
                      <Checkbox
                        checked={assignment.selected || false}
                        onCheckedChange={() => toggleAssignmentSelection(assignment.id)}
                        className="border-slate-400"
                      />
                    </div>
                    <div className="font-medium">{assignment.user}</div>
                    <div>{assignment.department}</div>
                    <div className="font-mono text-sm">{assignment.pc}</div>
                    <div className="text-sm">{assignment.configuration}</div>
                    <div className="text-sm">
                      {assignment.accessories}
                      {assignment.userId ? (
                        <>
                          <br />
                          <div className="mt-1 text-xs">
                            <strong className="text-blue-300">Équipements GLPI:</strong>
                            {assetsLoading ? (
                              <div className="text-blue-300 flex items-center gap-1 mt-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Chargement...
                              </div>
                            ) : userAssetsMap[assignment.userId] ? (
                              <div className="mt-1 space-y-1">
                                {Object.entries(userAssetsMap[assignment.userId]).map(([type, items]) => (
                                  <div key={type} className="text-slate-400">
                                    <span className="font-medium text-slate-300">{type}:</span>{" "}
                                    {items.length > 0 ? (
                                      items
                                        .map((item: any) => {
                                          return (
                                            item.name ||
                                            item.completename ||
                                            item[1] ||
                                            `${type} ${item.id || "unknown"}`
                                          )
                                        })
                                        .join(", ")
                                    ) : (
                                      <span className="text-slate-500">Aucun</span>
                                    )}
                                  </div>
                                ))}
                                {Object.values(userAssetsMap[assignment.userId]).every(
                                  (items) => items.length === 0,
                                ) && <div className="text-slate-500 italic">Aucun équipement trouvé</div>}
                              </div>
                            ) : (
                              <div className="text-yellow-400 mt-1">Chargement assets...</div>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <br />
                          <div className="text-xs text-red-400">Pas d'userId pour cet assignment</div>
                        </>
                      )}
                    </div>
                    <div className="text-sm">{new Date(assignment.date).toLocaleDateString()}</div>
                    <div className="text-sm">{assignment.createdBy}</div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-slate-600 text-slate-300 hover:bg-slate-600 bg-transparent px-2"
                        onClick={() => handleEditClick(assignment)}
                      >
                        <Edit className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-600 text-red-400 hover:bg-red-900 bg-transparent px-2"
                        onClick={() => handleDeleteClick(assignment)}
                        disabled={deleteLoading === assignment.id}
                      >
                        {deleteLoading === assignment.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Dialog de confirmation de suppression */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-md">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Supprimer l'assignement
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-4 bg-red-900/20 border border-red-700 rounded-lg">
                <p className="text-red-300 text-sm">
                  Êtes-vous sûr de vouloir supprimer l'assignement de <strong>{assignmentToDelete?.pc}</strong> à{" "}
                  <strong>{assignmentToDelete?.user}</strong> ?
                </p>
                <p className="text-red-400 text-xs mt-2">Cette action ne peut pas être annulée.</p>
              </div>
              <div>
                <Label htmlFor="deleteReason" className="text-white">
                  Raison de la suppression (optionnel)
                </Label>
                <Textarea
                  id="deleteReason"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  className="bg-slate-700 border-slate-600 text-white"
                  placeholder="Ex: Changement de poste, départ de l'employé..."
                  rows={3}
                />
              </div>
              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleDeleteAssignment}
                  disabled={deleteLoading === assignmentToDelete?.id}
                  className="flex-1 bg-red-600 hover:bg-red-700"
                >
                  {deleteLoading === assignmentToDelete?.id ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4 mr-2" />
                  )}
                  Supprimer
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDeleteDialogOpen(false)}
                  className="flex-1 border-slate-600 text-white hover:bg-slate-700"
                >
                  Annuler
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog d'édition */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-md">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2">
                <Edit className="w-5 h-5 text-blue-500" />
                Modifier l'assignement
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {assignmentToEdit && (
                <div className="p-3 bg-slate-700 rounded-lg text-sm">
                  <div className="text-slate-300 mb-2">Assignement actuel:</div>
                  <div className="space-y-1 text-slate-400">
                    <div>👤 Utilisateur: {assignmentToEdit.user}</div>
                    <div>💻 PC: {assignmentToEdit.pc}</div>
                    <div>🏢 Département: {assignmentToEdit.department}</div>
                  </div>
                </div>
              )}
              <div>
                <Label htmlFor="editDepartment" className="text-white">
                  Nouveau Département
                </Label>
                <Input
                  id="editDepartment"
                  value={editAssignment.department}
                  onChange={(e) => setEditAssignment((prev) => ({ ...prev, department: e.target.value }))}
                  className="bg-slate-700 border-slate-600 text-white"
                  placeholder="Ex: IT, Comptabilité, RH..."
                />
              </div>
              <div>
                <Label htmlFor="editAccessories" className="text-white">
                  Nouveaux Accessoires
                </Label>
                <Input
                  id="editAccessories"
                  value={editAssignment.accessories}
                  onChange={(e) => setEditAssignment((prev) => ({ ...prev, accessories: e.target.value }))}
                  className="bg-slate-700 border-slate-600 text-white"
                  placeholder="Ex: Clavier, Souris, Écran..."
                />
              </div>
              <div>
                <Label htmlFor="editComment" className="text-white">
                  Commentaire de modification
                </Label>
                <Textarea
                  id="editComment"
                  value={editAssignment.comment}
                  onChange={(e) => setEditAssignment((prev) => ({ ...prev, comment: e.target.value }))}
                  className="bg-slate-700 border-slate-600 text-white"
                  placeholder="Raison de la modification..."
                  rows={3}
                />
              </div>
              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleUpdateAssignment}
                  disabled={loading}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Edit className="w-4 h-4 mr-2" />}
                  Sauvegarder
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setEditDialogOpen(false)}
                  className="flex-1 border-slate-600 text-white hover:bg-slate-700"
                >
                  Annuler
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  )
}
