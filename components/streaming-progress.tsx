"use client"

import { Progress } from "@/components/ui/progress"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2, Zap } from "lucide-react"

interface StreamingProgressProps {
    progress: {
        current: number
        total: number
        percentage: number
        message: string
    } | null
    loading: boolean
    mode: "fast" | "complete"
}

export function StreamingProgress({ progress, loading, mode }: StreamingProgressProps) {
    if (!loading && !progress) return null

    return (
        <Card className="bg-slate-800 border-slate-700 mb-4">
            <CardContent className="p-4">
                <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                    <div className="flex-1">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-white text-sm font-medium">{progress?.message || "Initialisation..."}</span>
                            <div className="flex items-center gap-2">
                                <Zap className={`w-4 h-4 ${mode === "fast" ? "text-green-400" : "text-blue-400"}`} />
                                <span className="text-slate-400 text-xs">Mode {mode === "fast" ? "RAPIDE" : "COMPLET"}</span>
                                {progress && (
                                    <span className="text-slate-300 text-sm">
                                        {progress.current}/{progress.total} ({progress.percentage}%)
                                    </span>
                                )}
                            </div>
                        </div>
                        {progress && <Progress value={progress.percentage} className="h-2 bg-slate-700" />}
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
