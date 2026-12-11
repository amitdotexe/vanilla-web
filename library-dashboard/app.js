const DEFAULT_CSV = "./library_occupancy_demo_odd_semester_2026.csv";
const REQUIRED = ["Date", "Academic_Phase", "Time_Slot", "Day", "Student_Count", "Occupancy_Percent"];

const COLORS = { Morning: "#6F88BD", Afternoon: "#6DBE4B", Evening: "#1F3A1B" };
const PHASE_COLORS = ["#6DBE4B", "#6F88BD", "#9DDB80", "#9DAFD2"];
const AXIS_TEXT = "#7a8a80";
const GRID = "#e9eee9";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let allRows = [];
let filteredRows = [];

/* CSV PARSER */

function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/);

    function splitLine(line) {
        const result = [];
        let value = "";
        let quoted = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"' && line[i + 1] === '"') {
                value += '"';
                i++;
            } else if (char === '"') {
                quoted = !quoted;
            } else if (char === "," && !quoted) {
                result.push(value);
                value = "";
            } else {
                value += char;
            }
        }

        result.push(value);
        return result;
    }

    const headers = splitLine(lines.shift()).map(h => h.trim());

    return lines.filter(Boolean).map(line => {
        const values = splitLine(line);
        const row = {};
        headers.forEach((h, i) => (row[h] = values[i] ?? ""));
        return row;
    });
}

/* DATA LOADING */

function ingest(text, name) {
    const rows = parseCSV(text.replace(/^\uFEFF/, ""));

    if (!rows.length) throw new Error("CSV has no data rows.");

    const missing = REQUIRED.filter(col => !(col in rows[0]));
    if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);

    allRows = rows
        .map(row => ({
            ...row,
            Student_Count: Number(row.Student_Count),
            Occupancy_Percent: Number(row.Occupancy_Percent),
            Library_Capacity: Number(row.Library_Capacity)
        }))
        .sort((a, b) => a.Date.localeCompare(b.Date));

    const first = allRows[0].Date;
    const last = allRows[allRows.length - 1].Date;
    const capacity = allRows.find(r => r.Library_Capacity > 0)?.Library_Capacity ?? 500;

    $("fileName").textContent = $("chipName").textContent = name;
    $("fileName").title = name;
    $("fileMeta").textContent = `${allRows.length} rows, ${first} to ${last}`;
    $("capNote").textContent = `Capacity: ${capacity}`;

    const phaseSelect = $("phaseFilter");
    phaseSelect.length = 1;
    [...new Set(allRows.map(r => r.Academic_Phase))].forEach(p => phaseSelect.add(new Option(p, p)));

    resetFilters();
}

async function loadDefault() {
    try {
        const response = await fetch(DEFAULT_CSV);
        if (!response.ok) throw new Error("Default CSV not found.");
        ingest(await response.text(), DEFAULT_CSV.split("/").pop());
    } catch (error) {
        $("status").textContent = "No data loaded";
        $("fileName").textContent = $("chipName").textContent = "No file";
        $("fileMeta").textContent = "Upload a CSV to begin";
        $("fileError").textContent = `${error.message} Use Replace CSV to load a file.`;
        document.body.classList.add("sidebar-open");
    }
}

/* FILTERS */

function resetFilters() {
    $("phaseFilter").value = "all";
    $("slotFilter").value = "all";
    $("fromDate").value = allRows[0].Date;
    $("toDate").value = allRows[allRows.length - 1].Date;
    applyFilters();
}

function applyFilters() {
    const phase = $("phaseFilter").value;
    const slot = $("slotFilter").value;
    const from = $("fromDate").value;
    const to = $("toDate").value;

    filteredRows = allRows.filter(row =>
        (phase === "all" || row.Academic_Phase === phase) &&
        (slot === "all" || row.Time_Slot === slot) &&
        (!from || row.Date >= from) &&
        (!to || row.Date <= to)
    );

    $("status").textContent = `${filteredRows.length} of ${allRows.length} observations`;
    renderDashboard();
}

/* UI WIRING */

function bindEvents() {
    ["phaseFilter", "slotFilter", "fromDate", "toDate"].forEach(id =>
        $(id).addEventListener("change", () => allRows.length && applyFilters())
    );

    $("resetBtn").addEventListener("click", () => allRows.length && resetFilters());

    $("csvInput").addEventListener("change", async event => {
        const file = event.target.files[0];
        if (!file) return;

        try {
            ingest(await file.text(), file.name);
            $("fileError").textContent = "";
        } catch (error) {
            $("fileError").textContent = `${error.message} Previous file kept.`;
        }

        event.target.value = "";
    });

    const setSidebar = open => document.body.classList.toggle("sidebar-open", open);
    $("menuBtn").addEventListener("click", () => setSidebar(true));
    $("closeBtn").addEventListener("click", () => setSidebar(false));
    $("scrim").addEventListener("click", () => setSidebar(false));
    document.addEventListener("keydown", e => e.key === "Escape" && setSidebar(false));

    if (window.innerWidth > 950) setSidebar(true);

    // Redraw canvases only when width changes (sidebar push, window resize)
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
        const width = Math.round(entry.contentRect.width);
        if (width !== lastWidth && filteredRows.length) renderDashboard();
        lastWidth = width;
    }).observe(document.querySelector(".dashboard"));
}

/* HELPERS */

const average = values => values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;

const formatNumber = value => Math.round(value).toLocaleString("en-IN");

// One pass: key -> { s: sum, n: count }
function groupSum(keyFn) {
    const map = new Map();
    for (const row of filteredRows) {
        const key = keyFn(row);
        const acc = map.get(key) || { s: 0, n: 0 };
        acc.s += row.Student_Count;
        acc.n++;
        map.set(key, acc);
    }
    return map;
}

function phaseAverages() {
    return [...groupSum(r => r.Academic_Phase)]
        .map(([phase, { s, n }]) => ({ phase, value: s / n }))
        .sort((a, b) => b.value - a.value);
}

/* MAIN RENDER */

function renderDashboard() {
    if (!filteredRows.length) {
        ["avgKpi", "peakKpi", "capacityKpi", "rowsKpi"].forEach(id => ($(id).textContent = "—"));
        $("heatmap").textContent = "No matching data";
        $("phaseBars").innerHTML = "";
        $("topTable").innerHTML = "";
        $("slotLegend").innerHTML = "";
        ["trendChart", "phaseChart", "slotChart"].forEach(id => clearCanvas($(id)));
        return;
    }

    renderKPIs();
    drawTrendChart();
    drawPhaseChart();
    drawHeatmap();
    drawSlotDonut();
    renderPhaseBars();
    renderTopTable();
}

function renderKPIs() {
    const peakRow = filteredRows.reduce((a, b) => (b.Student_Count > a.Student_Count ? b : a));

    $("avgKpi").textContent = formatNumber(average(filteredRows.map(r => r.Student_Count)));
    $("peakKpi").textContent = formatNumber(peakRow.Student_Count);
    $("peakNote").textContent = `${peakRow.Date}, ${peakRow.Time_Slot}`;
    $("capacityKpi").textContent = average(filteredRows.map(r => r.Occupancy_Percent)).toFixed(1) + "%";
    $("rowsKpi").textContent = filteredRows.length;
}

/* CANVAS */

function canvasContext(canvas) {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    const context = canvas.getContext("2d");
    context.scale(ratio, ratio);

    return { context, width, height };
}

function clearCanvas(canvas) {
    const { context, width, height } = canvasContext(canvas);
    context.clearRect(0, 0, width, height);
}

function drawYAxis(ctx, width, height, pad, maxValue) {
    ctx.font = "10px 'DM Sans', Arial";
    ctx.fillStyle = AXIS_TEXT;
    ctx.strokeStyle = GRID;
    ctx.textAlign = "right";

    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (height - pad.top - pad.bottom) * i / 4;

        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(width - pad.right, y);
        ctx.stroke();

        ctx.fillText(Math.round(maxValue * (1 - i / 4)), pad.left - 8, y + 3);
    }
}

/* 1. LINE CHART */

function drawTrendChart() {
    const { context: ctx, width, height } = canvasContext($("trendChart"));
    const pad = { left: 38, right: 12, top: 12, bottom: 30 };

    const dates = [...new Set(filteredRows.map(r => r.Date))].sort();
    const selectedSlot = $("slotFilter").value;
    const slots = selectedSlot === "all" ? Object.keys(COLORS) : [selectedSlot];
    const grouped = groupSum(r => `${r.Date}|${r.Time_Slot}`);

    const series = slots.map(slot => ({
        slot,
        values: dates.map(date => {
            const g = grouped.get(`${date}|${slot}`);
            return g ? g.s / g.n : null;
        })
    }));

    const maxValue = Math.max(50, ...series.flatMap(s => s.values.filter(v => v !== null))) * 1.15;

    const xAt = i => pad.left + (width - pad.left - pad.right) * (dates.length === 1 ? 0.5 : i / (dates.length - 1));
    const yAt = v => height - pad.bottom - (height - pad.top - pad.bottom) * v / maxValue;

    drawYAxis(ctx, width, height, pad, maxValue);

    series.forEach(({ slot, values }) => {
        ctx.beginPath();
        ctx.strokeStyle = COLORS[slot];
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";

        let started = false;
        values.forEach((value, i) => {
            if (value === null) return;
            started ? ctx.lineTo(xAt(i), yAt(value)) : ctx.moveTo(xAt(i), yAt(value));
            started = true;
        });

        ctx.stroke();
    });

    ctx.fillStyle = AXIS_TEXT;
    ctx.font = "10px 'DM Sans', Arial";
    ctx.textAlign = "center";

    const labelCount = Math.min(6, dates.length);
    for (let i = 0; i < labelCount; i++) {
        const index = Math.round(i * (dates.length - 1) / Math.max(1, labelCount - 1));
        ctx.fillText(dates[index].slice(5), xAt(index), height - 8);
    }
}

/* 2. BAR CHART */

function drawPhaseChart() {
    const { context: ctx, width, height } = canvasContext($("phaseChart"));
    const pad = { left: 38, right: 10, top: 12, bottom: 55 };

    const phases = phaseAverages();
    const maxValue = Math.max(50, ...phases.map(p => p.value)) * 1.15;

    drawYAxis(ctx, width, height, pad, maxValue);

    const step = (width - pad.left - pad.right) / Math.max(1, phases.length);
    const barWidth = Math.min(34, step * 0.58);

    phases.forEach((item, index) => {
        const x = pad.left + index * step + (step - barWidth) / 2;
        const barHeight = (height - pad.top - pad.bottom) * item.value / maxValue;

        ctx.fillStyle = PHASE_COLORS[index % PHASE_COLORS.length];
        ctx.beginPath();
        ctx.roundRect(x, height - pad.bottom - barHeight, barWidth, barHeight, 6);
        ctx.fill();

        ctx.save();
        ctx.translate(x + barWidth / 2, height - pad.bottom + 8);
        ctx.rotate(-0.55);
        ctx.textAlign = "right";
        ctx.fillStyle = AXIS_TEXT;
        ctx.font = "9px 'DM Sans', Arial";
        ctx.fillText(item.phase, 0, 0);
        ctx.restore();
    });
}

/* 3. HEATMAP */

function drawHeatmap() {
    const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const slots = ["Morning", "Afternoon", "Evening"];

    const grouped = groupSum(r => `${r.Time_Slot}|${r.Day}`);
    const avg = (slot, day) => {
        const g = grouped.get(`${slot}|${day}`);
        return g ? g.s / g.n : null;
    };

    const maxValue = Math.max(1, ...slots.flatMap(s => weekdays.map(d => avg(s, d) ?? 0)));

    let html = "<div></div>" + weekdays.map(d => `<div class="heat-head">${d.slice(0, 3)}</div>`).join("");

    slots.forEach(slot => {
        html += `<div class="heat-label">${slot}</div>`;

        weekdays.forEach(day => {
            const value = avg(slot, day);
            const opacity = 0.1 + 0.85 * (value ?? 0) / maxValue;

            html += `
                <div class="heat-cell"
                    title="${slot}, ${day}: ${value === null ? "no data" : value.toFixed(1) + " students"}"
                    style="background: rgba(109,190,75,${opacity}); color: ${opacity > 0.6 ? "#ffffff" : "#1F3A1B"};">
                    ${value === null ? "—" : Math.round(value)}
                </div>`;
        });
    });

    $("heatmap").innerHTML = html;
}

/* 4. DOUGHNUT */

function drawSlotDonut() {
    const { context: ctx, width, height } = canvasContext($("slotChart"));

    const grouped = groupSum(r => r.Time_Slot);
    const groups = Object.keys(COLORS)
        .map(slot => ({ slot, value: grouped.get(slot)?.s ?? 0 }))
        .filter(g => g.value > 0);

    const total = groups.reduce((s, g) => s + g.value, 0);
    if (!total) return;

    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.36;
    const inner = radius * 0.62;

    let angle = -Math.PI / 2;

    groups.forEach(group => {
        const end = angle + group.value / total * Math.PI * 2;

        ctx.beginPath();
        ctx.arc(cx, cy, radius, angle, end);
        ctx.arc(cx, cy, inner, end, angle, true);
        ctx.closePath();
        ctx.fillStyle = COLORS[group.slot];
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();

        angle = end;
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#1E2B22";
    ctx.font = "bold 20px 'Bricolage Grotesque', Arial";
    ctx.fillText(formatNumber(total), cx, cy + 2);

    ctx.fillStyle = AXIS_TEXT;
    ctx.font = "10px 'DM Sans', Arial";
    ctx.fillText("Total counts", cx, cy + 18);

    $("slotLegend").innerHTML = groups.map(g => `
        <span><span style="color:${COLORS[g.slot]}">●</span> ${g.slot}: ${(g.value / total * 100).toFixed(1)}%</span>
    `).join("");
}

/* 5. PHASE RANKING */

function renderPhaseBars() {
    const groups = phaseAverages();
    const maxValue = Math.max(1, ...groups.map(g => g.value));

    $("phaseBars").innerHTML = groups.map((g, i) => `
        <div class="phase-row">
            <span class="phase-name" title="${esc(g.phase)}">${esc(g.phase)}</span>
            <div class="track">
                <div class="fill" style="width:${g.value / maxValue * 100}%; background:${PHASE_COLORS[i % PHASE_COLORS.length]};"></div>
            </div>
            <span class="phase-number">${g.value.toFixed(1)}</span>
        </div>
    `).join("");
}

/* 6. TOP TABLE */

function renderTopTable() {
    const topRows = [...filteredRows].sort((a, b) => b.Student_Count - a.Student_Count).slice(0, 8);

    $("topTable").innerHTML = topRows.map(row => `
        <tr>
            <td>${esc(row.Date)}</td>
            <td>${esc(row.Academic_Phase)}</td>
            <td>${esc(row.Time_Slot)}</td>
            <td><strong>${row.Student_Count}</strong></td>
        </tr>
    `).join("");
}

/* START */

bindEvents();
loadDefault();