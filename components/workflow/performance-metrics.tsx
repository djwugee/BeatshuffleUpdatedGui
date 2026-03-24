/**
 * Performance Metrics Component
 * Real-time GPU/CPU performance tracking and comparison
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { Badge } from '@/components/ui/badge'

interface TaskStats {
  taskType: string
  gpuCount: number
  cpuCount: number
  gpuAvgTime: number
  cpuAvgTime: number
  gpuTotalTime: number
  cpuTotalTime: number
}

interface PerformanceMetricsProps {
  metrics: TaskStats[] | null
}

export function PerformanceMetrics({ metrics }: PerformanceMetricsProps) {
  if (!metrics || metrics.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">No performance data yet</p>
      </div>
    )
  }

  // Prepare chart data
  const chartData = metrics.map(stat => ({
    name: stat.taskType,
    'GPU Avg': Math.round(stat.gpuAvgTime * 100) / 100,
    'CPU Avg': Math.round(stat.cpuAvgTime * 100) / 100,
  }))

  const improvementData = metrics.map(stat => ({
    name: stat.taskType,
    Improvement:
      stat.cpuAvgTime > 0
        ? Math.round((stat.cpuAvgTime / stat.gpuAvgTime) * 100) / 100
        : 0,
    'GPU Executions': stat.gpuCount,
    'CPU Executions': stat.cpuCount,
  }))

  const totalGpuTime = metrics.reduce((sum, stat) => sum + stat.gpuTotalTime, 0)
  const totalCpuTime = metrics.reduce((sum, stat) => sum + stat.cpuTotalTime, 0)
  const totalGpuCount = metrics.reduce((sum, stat) => sum + stat.gpuCount, 0)
  const totalCpuCount = metrics.reduce((sum, stat) => sum + stat.cpuCount, 0)

  return (
    <div className="space-y-6 overflow-y-auto h-full">
      {/* Summary Stats */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Total GPU Time</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-accent">
              {(totalGpuTime / 1000).toFixed(2)}s
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {totalGpuCount} executions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Total CPU Time</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {(totalCpuTime / 1000).toFixed(2)}s
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {totalCpuCount} executions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Avg Improvement</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">
              {metrics.length > 0
                ? (
                    metrics.reduce((sum, stat) =>
                      stat.cpuAvgTime > 0 ? sum + stat.cpuAvgTime / stat.gpuAvgTime : sum,
                      0
                    ) / metrics.length
                  ).toFixed(1)
                : '0'}
              x
            </div>
            <p className="text-xs text-muted-foreground mt-1">GPU vs CPU speedup</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">GPU Utilization</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {((totalGpuCount / (totalGpuCount + totalCpuCount)) * 100).toFixed(0)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">Tasks on GPU</p>
          </CardContent>
        </Card>
      </div>

      {/* Performance Comparison Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Execution Time Comparison</CardTitle>
          <CardDescription>GPU vs CPU average execution time per task type</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#4b5563" />
              <XAxis dataKey="name" stroke="#9ca3af" />
              <YAxis stroke="#9ca3af" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1f2937',
                  border: '1px solid #4b5563',
                  borderRadius: '8px',
                }}
              />
              <Legend />
              <Bar dataKey="GPU Avg" fill="#10b981" />
              <Bar dataKey="CPU Avg" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Speedup Chart */}
      <Card>
        <CardHeader>
          <CardTitle>GPU Speedup Factor</CardTitle>
          <CardDescription>Performance improvement ratio (CPU time / GPU time)</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={improvementData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#4b5563" />
              <XAxis dataKey="name" stroke="#9ca3af" />
              <YAxis stroke="#9ca3af" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1f2937',
                  border: '1px solid #4b5563',
                  borderRadius: '8px',
                }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="Improvement"
                stroke="#06b6d4"
                dot={{ fill: '#06b6d4' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Detailed Task Stats */}
      <Card>
        <CardHeader>
          <CardTitle>Task Statistics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {metrics.map(stat => (
              <div key={stat.taskType} className="border-b border-border pb-4 last:border-0">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-semibold text-sm">{stat.taskType}</h4>
                  {stat.gpuAvgTime > 0 && stat.cpuAvgTime > 0 && (
                    <Badge>
                      {(stat.cpuAvgTime / stat.gpuAvgTime).toFixed(1)}x faster on GPU
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="text-muted-foreground">GPU Avg</p>
                    <p className="font-mono text-accent">
                      {stat.gpuAvgTime.toFixed(2)}ms
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">CPU Avg</p>
                    <p className="font-mono text-primary">
                      {stat.cpuAvgTime.toFixed(2)}ms
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">GPU Runs</p>
                    <p className="font-mono">{stat.gpuCount}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">CPU Runs</p>
                    <p className="font-mono">{stat.cpuCount}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
