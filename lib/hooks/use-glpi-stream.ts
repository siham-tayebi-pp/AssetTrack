"use client"

import { useState, useEffect, useCallback, useRef } from "react"

export interface StreamedComputer {
  id: number
  name: string
  serial?: string
  assignedUser?: any
  components?: any
  states_id?: string
  lastSeen?: string
  [key: string]: any
}

interface StreamProgress {
  current: number
  total: number
  percentage: number
  message: string
}

export function useGLPIStream() {
  const [computers, setComputers] = useState<StreamedComputer[]>([])
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<StreamProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [completed, setCompleted] = useState(false)
  const eventSourceRef = useRef<EventSource | null>(null)

  const startStream = useCallback((mode: "fast" | "complete" = "fast") => {
    // Reset state
    setComputers([])
    setLoading(true)
    setProgress(null)
    setError(null)
    setCompleted(false)

    // Fermer la connexion précédente si elle existe
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }

    console.log(`🚀 Démarrage du streaming mode ${mode}`)

    // 🔧 UTILISER LA BONNE ROUTE
    const eventSource = new EventSource(`/api/glpi/computer-stream?mode=${mode}`)
    eventSourceRef.current = eventSource

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        switch (data.type) {
          case "start":
            console.log("📡 Streaming démarré:", data.message)
            break

          case "progress":
            console.log("📊 Progrès:", data.message)
            if (data.current && data.total) {
              setProgress({
                current: data.current,
                total: data.total,
                percentage: data.percentage || 0,
                message: data.message,
              })
            }
            break

          case "computer":
            console.log(`✅ PC reçu: ${data.data.name}`)
            console.log("🐛 COMPOSANTS BRUTS REÇUS:", data.data.components)

            // 🚫 PAS D'ENRICHISSEMENT - DONNÉES BRUTES UNIQUEMENT
            const rawComputer = data.data
            setComputers((prev) => [...prev, rawComputer])
            break

          case "complete":
            console.log("🎉 Streaming terminé:", data.message)
            setLoading(false)
            setCompleted(true)
            setProgress(null)
            eventSource.close()
            break

          case "error":
            console.error("❌ Erreur streaming:", data.message)
            setError(data.message)
            setLoading(false)
            eventSource.close()
            break
        }
      } catch (e) {
        console.error("Erreur parsing SSE:", e)
      }
    }

    eventSource.onerror = (error) => {
      console.error("❌ Erreur EventSource:", error)
      setError("Erreur de connexion au streaming")
      setLoading(false)
      eventSource.close()
    }
  }, [])

  const stopStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
    setLoading(false)
  }, [])

  // Cleanup à la destruction du composant
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }
    }
  }, [])

  return {
    computers,
    loading,
    progress,
    error,
    completed,
    startStream,
    stopStream,
  }
}
