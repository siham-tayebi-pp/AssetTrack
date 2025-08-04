"use client"

import { useState, useCallback } from "react"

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

interface StreamProgress {
    current: number
    total: number
    currentType: string
    isComplete: boolean
}

export function useAssignmentsStream(endpoint = "/api/glpi/assignments-stream") {
    const [assignments, setAssignments] = useState<Assignment[]>([])
    const [computers, setComputers] = useState<Computer[]>([])
    const [users, setUsers] = useState<GLPIUser[]>([])
    const [userAssetsMap, setUserAssetsMap] = useState<Record<number, Record<string, any[]>>>({})
    const [streamProgress, setStreamProgress] = useState<StreamProgress>({
        current: 0,
        total: 0,
        currentType: "",
        isComplete: false,
    })
    const [isStreaming, setIsStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const fetchAssignmentsStream = useCallback(async () => {
        try {
            setIsStreaming(true)
            setError(null)
            setAssignments([])
            setComputers([])
            setUsers([])
            setUserAssetsMap({})
            setStreamProgress({ current: 0, total: 0, currentType: "", isComplete: false })

            console.log(`🚀 Starting assignments stream from ${endpoint}...`)

            const response = await fetch(endpoint)

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`)
            }

            const reader = response.body?.getReader()
            const decoder = new TextDecoder()

            if (!reader) {
                throw new Error("No reader available")
            }

            let buffer = ""

            while (true) {
                const { done, value } = await reader.read()

                if (done) {
                    console.log("✅ Assignments stream completed")
                    setStreamProgress((prev) => ({ ...prev, isComplete: true }))
                    break
                }

                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split("\n")
                buffer = lines.pop() || ""

                for (const line of lines) {
                    if (line.trim() === "") continue

                    try {
                        if (line.startsWith("data: ")) {
                            const data = JSON.parse(line.slice(6))

                            if (data.type === "progress") {
                                console.log(`📊 Assignments Progress: ${data.current}/${data.total} - ${data.currentType}`)
                                setStreamProgress({
                                    current: data.current,
                                    total: data.total,
                                    currentType: data.currentType,
                                    isComplete: false,
                                })
                            } else if (data.type === "users") {
                                console.log(`👥 Received ${data.users.length} users for assignments`)
                                setUsers(data.users)
                            } else if (data.type === "computers") {
                                console.log(`💻 Received ${data.computers.length} computers for assignments`)
                                setComputers(data.computers)
                            } else if (data.type === "assignments") {
                                console.log(`📋 Received ${data.assignments.length} assignments`)
                                // MODIFICATION: Afficher les assignments immédiatement
                                setAssignments(data.assignments)
                                setIsStreaming(false) // Arrêter le loading dès que les assignments arrivent
                            } else if (data.type === "userAssets") {
                                console.log(`📦 Received assets for user ${data.userId}`)
                                setUserAssetsMap((prev) => ({
                                    ...prev,
                                    [data.userId]: data.assets,
                                }))
                            } else if (data.type === "complete") {
                                console.log("🎉 Assignments stream complete!")
                                setStreamProgress((prev) => ({ ...prev, isComplete: true }))
                            } else if (data.type === "error") {
                                throw new Error(data.message)
                            }
                        }
                    } catch (parseError) {
                        console.error("❌ Error parsing assignments stream data:", parseError)
                    }
                }
            }
        } catch (error) {
            console.error("❌ Assignments stream error:", error)
            setError(error instanceof Error ? error.message : "Erreur inconnue")
        } finally {
            setIsStreaming(false)
        }
    }, [endpoint])

    return {
        assignments,
        computers,
        users,
        userAssetsMap,
        streamProgress,
        isStreaming,
        loading: isStreaming, // Alias pour compatibilité
        error,
        fetchAssignmentsStream,
    }
}
