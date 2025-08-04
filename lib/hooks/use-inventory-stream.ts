"use client"

import { useState, useCallback } from "react"

interface InventoryItem {
    id: number
    name: string
    type: string
    brand?: string
    model?: string
    serial?: string
    otherserial?: string
    status: string
    condition?: string
    date_creation: string
    date_mod: string
    locations_id?: number
    states_id?: number
    manufacturers_id?: string
    assignedUser?: {
        id: number
        name: string
        firstname?: string
        realname?: string
    } | null
    quantity?: number
}

interface StreamProgress {
    current: number
    total: number
    currentType: string
    isComplete: boolean
}

export function useInventoryStream(endpoint = "/api/glpi/inventory-stream") {
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
    const [streamProgress, setStreamProgress] = useState<StreamProgress>({
        current: 0,
        total: 0,
        currentType: "",
        isComplete: false,
    })
    const [isStreaming, setIsStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const fetchInventoryStream = useCallback(async () => {
        try {
            setIsStreaming(true)
            setError(null)
            setInventoryItems([])
            setStreamProgress({ current: 0, total: 0, currentType: "", isComplete: false })

            console.log(`🚀 Starting stream from ${endpoint}...`)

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
            let allItems: InventoryItem[] = []

            while (true) {
                const { done, value } = await reader.read()

                if (done) {
                    console.log("✅ Stream completed")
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
                                console.log(`📊 Progress: ${data.current}/${data.total} - ${data.currentType}`)
                                setStreamProgress({
                                    current: data.current,
                                    total: data.total,
                                    currentType: data.currentType,
                                    isComplete: false,
                                })
                            } else if (data.type === "items") {
                                console.log(`📦 Received ${data.items.length} items of type ${data.itemType}`)
                                allItems = [...allItems, ...data.items]
                                setInventoryItems(allItems)
                            } else if (data.type === "profiles") {
                                console.log(`📋 Received ${data.profiles.length} profiles`)
                                // Gérer les profils si nécessaire
                            } else if (data.type === "complete") {
                                console.log("🎉 Stream complete!")
                                setStreamProgress((prev) => ({ ...prev, isComplete: true }))
                            } else if (data.type === "error") {
                                throw new Error(data.message)
                            }
                        }
                    } catch (parseError) {
                        console.error("❌ Error parsing stream data:", parseError)
                    }
                }
            }
        } catch (error) {
            console.error("❌ Stream error:", error)
            setError(error.message)
        } finally {
            setIsStreaming(false)
        }
    }, [endpoint])

    return {
        inventoryItems,
        streamProgress,
        isStreaming,
        loading: isStreaming, // Alias pour compatibilité
        error,
        fetchInventoryStream,
    }
}
