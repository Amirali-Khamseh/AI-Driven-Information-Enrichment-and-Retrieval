"use client";

import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

interface VisitorData {
  date: string;
  homePage: number;
  courseDiscovery: number;
  courseDetails: number;
}

interface VisitorChartProps {
  data: VisitorData[];
  height?: number;
  selectedPage?: "homePage" | "courseDiscovery" | "courseDetails";
}

export function VisitorBarChart({
  data,
  height = 300,
  selectedPage,
}: VisitorChartProps) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const isDark = theme === "dark";
  const textColor = isDark ? "#cbd5e1" : "#64748b";
  const gridColor = isDark ? "#333333" : "#e5e7eb";
  const backgroundColor = isDark ? "#1e293b" : "#ffffff";

  // Prepare datasets based on selected page
  const datasets = [];

  if (!selectedPage || selectedPage === "homePage") {
    datasets.push({
      label: "Home Page",
      data: data.map((d) => d.homePage),
      backgroundColor: "#3b82f6",
      borderRadius: 4,
      borderSkipped: false,
    });
  }

  if (!selectedPage || selectedPage === "courseDiscovery") {
    datasets.push({
      label: "Course Discovery",
      data: data.map((d) => d.courseDiscovery),
      backgroundColor: "#8b5cf6",
      borderRadius: 4,
      borderSkipped: false,
    });
  }

  if (!selectedPage || selectedPage === "courseDetails") {
    datasets.push({
      label: "Course Details",
      data: data.map((d) => d.courseDetails),
      backgroundColor: "#10b981",
      borderRadius: 4,
      borderSkipped: false,
    });
  }

  const chartData = {
    labels: data.map((d) => d.date),
    datasets,
  };

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        labels: {
          color: textColor,
          font: {
            size: 12,
          },
          padding: 15,
        },
      },
      tooltip: {
        backgroundColor: backgroundColor,
        borderColor: gridColor,
        borderWidth: 1,
        titleColor: textColor,
        bodyColor: textColor,
        padding: 12,
        displayColors: true,
        callbacks: {
          label: function (context) {
            const value = context.parsed.y ?? 0;
            return `${context.dataset.label}: ${value.toLocaleString()}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: {
          display: false,
          color: gridColor,
        },
        ticks: {
          color: textColor,
          font: {
            size: 11,
          },
          maxRotation: 45,
          minRotation: 45,
        },
      },
      y: {
        grid: {
          color: gridColor,
        },
        ticks: {
          color: textColor,
          font: {
            size: 11,
          },
          stepSize: 1,
          callback: function (value) {
            if (Number.isInteger(value)) {
              return value;
            }
            return null;
          },
        },
      },
    },
  };

  return (
    <div style={{ width: "300px", height: `${height}px` }}>
      <Bar data={chartData} options={options} />
    </div>
  );
}
