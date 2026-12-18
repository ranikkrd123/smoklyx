import { useEffect, useRef } from 'react';
import {
    Chart, LineController, BarController, DoughnutController, LineElement, PointElement, BarElement, ArcElement,
    CategoryScale, LinearScale, Filler, Tooltip, Legend,
} from 'chart.js';

Chart.register(LineController, BarController, DoughnutController, LineElement, PointElement, BarElement, ArcElement, CategoryScale, LinearScale, Filler, Tooltip, Legend);

// Charts share the page's type and ink colours.
Chart.defaults.color = '#7A6F68';
Chart.defaults.borderColor = 'rgba(35, 31, 29, 0.08)';
Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, sans-serif';
Chart.defaults.font.size = 12;

export const chartCommon = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 1200, easing: 'easeOutQuart' },
    plugins: { legend: { display: false } },
};

/**
 * A Chart.js chart. The chart is built once; when `labels` or `data` change it is
 * updated in place, so new numbers animate in rather than redrawing from nothing.
 */
export default function ChartCanvas({ id, type, labels, data, dataset = {}, options = chartCommon }) {
    const canvas = useRef(null);
    const chart = useRef(null);

    useEffect(() => {
        chart.current = new Chart(canvas.current, {
            type,
            data: { labels: [...labels], datasets: [{ ...dataset, data: [...data] }] },
            options,
        });
        return () => {
            chart.current?.destroy();
            chart.current = null;
        };
        // Built once on purpose; later changes go through the effect below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const key = JSON.stringify([labels, data]);
    const drawnKey = useRef(key);
    useEffect(() => {
        const c = chart.current;
        if (!c || drawnKey.current === key) return;
        drawnKey.current = key;
        c.data.labels = [...labels];
        c.data.datasets[0].data = [...data];
        c.update();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return <canvas id={id} ref={canvas} />;
}
