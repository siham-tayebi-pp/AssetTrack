"use client"

import { Progress } from "@/components/ui/progress"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2, CheckCircle } from 'lucide-react'

interface AssignmentsStreamingProgressProps {
    current: number
    total: number
    currentType: string
    isComplete: boolean
    assignmentCount: number
}

export function AssignmentsStreamingProgress({
    current,
    total,
    currentType,
    isComplete,
    assignmentCount
}: AssignmentsStreamingProgressProps) {
    const percentage = total > 0 ? (current / total) * 100 : 0

    if (isComplete) {
        return (
            <Card className="bg-green-900/20 border-green-700 mb-4">
                <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                        <CheckCircle className="w-5 h-5 text-green-400" />
                        <div>
                            <p className="text-green-300 font-medium">✅ Assignments chargés avec succès!</p>
                            <p className="text-green-400 text-sm">{assignmentCount} assignments récupérés depuis GLPI</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className="bg-blue-900/20 border-blue-700 mb-4">
            <CardContent className="p-4">
                <div className="flex items-center gap-3 mb-3">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                    <div className="flex-1">
                        <p className="text-blue-300 font-medium">Chargement streaming des assignments GLPI...</p>
                        <p className="text-blue-400 text-sm">
                            {currentType} ({current}/{total})
                        </p>
                    </div>
                    <div className="text-blue-300 text-sm font-mono">{assignmentCount} assignments</div>
                </div>
                <Progress value={percentage} className="h-2 bg-slate-700 [&>div]:bg-blue-500" />
                <p className="text-xs text-blue-400 mt-2">{Math.round(percentage)}% terminé</p>
            </CardContent>
        </Card>
    )
}
