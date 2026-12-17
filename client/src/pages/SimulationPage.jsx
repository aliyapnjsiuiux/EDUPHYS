import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, Calculator, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Simulation from '../components/Simulation';
import { PageTitle } from '../components/Layout';
import { calculateGlb, sampleGlb, solveGlb } from '../physics/glb.js';
import { calculateGlbb, sampleGlbb } from '../physics/glbb.js';
import { calculateParabola, sampleParabola } from '../physics/parabola.js';
import { parseLocalizedNumber } from '../physics/shared.js';
import './simulation.css';

const initialGlb = { x0: '0', v: '5', t: '4' };
const initialGlbb = { x0: '0', v0: '0', a: '2', t: '4' };
const initialParabola = { v0: '20', theta: '30', h0: '0', g: '9,8' };
const initialCalculator = { s: '', v: '0,5', t: '24' };
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

function formatNumber(value) {
  return numberFormat.format(Number.isFinite(value) ? value : 0);
}

function Field({ label, symbol, unit, value, onChange, range, hint }) {
  return (
    <label className="physics-field">
      <span>{label} <b>({symbol})</b> <small>{unit}</small></span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`${label} ${symbol} dalam ${unit}`}
        placeholder="Masukkan angka"
      />
      <small className="field-range">{hint || `Rentang ${range}`}</small>
    </label>
  );
}

function ResultMetric({ label, value, unit, emphasis = false }) {
  return (
    <div className={`physics-metric${emphasis ? ' emphasis' : ''}`}>
      <span>{label}</span>
      <strong>{formatNumber(value)} <small>{unit}</small></strong>
    </div>
  );
}

function DataTable({ headers, rows }) {
  return (
    <div className="physics-table-wrap">
      <table className="physics-table">
        <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Steps({ rows }) {
  return (
    <section className="physics-card">
      <span className="eyebrow">LANGKAH PENYELESAIAN</span>
      <ol className="physics-steps">{rows.map((row) => <li key={row}>{row}</li>)}</ol>
    </section>
  );
}

function ChartPanel({ title, data, lines, yLabel }) {
  return (
    <section className="chart-card physics-chart">
      <span className="eyebrow">GRAFIK</span>
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 12, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e9e9e4" />
          <XAxis dataKey="time" type="number" domain={[0, 'dataMax']} tick={{ fontSize: 10 }} label={{ value: 'Waktu (s)', position: 'insideBottom', offset: -8, fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} label={{ value: yLabel, angle: -90, position: 'insideLeft', fontSize: 10 }} />
          <Tooltip formatter={(value) => formatNumber(value)} labelFormatter={(value) => `t = ${formatNumber(Number(value))} s`} />
          {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 10 }} />}
          {lines.map((line) => (
            <Line key={line.key} type="linear" dataKey={line.key} name={line.name} stroke={line.color} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function TrajectoryChart({ result, data, currentTime }) {
  const width = 420;
  const height = 320;
  const padding = 36;
  const scale = Math.min(
    (width - padding * 2) / Math.max(result.range, 1),
    (height - padding * 2) / Math.max(result.maxHeight, result.h0, 1),
  );
  const points = data.map((point) => `${padding + point.x * scale},${height - padding - point.y * scale}`).join(' ');
  const current = {
    x: result.vx * currentTime,
    y: result.h0 + result.v0y * currentTime - 0.5 * result.g * currentTime ** 2,
  };
  return (
    <section className="chart-card physics-chart">
      <span className="eyebrow">GRAFIK LINTASAN • SKALA X = Y</span>
      <h3>Posisi horizontal dan vertikal</h3>
      <svg className="trajectory-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Grafik lintasan parabola menggunakan skala fisik yang sama pada sumbu x dan y">
        <path d={`M${padding} ${padding}V${height - padding}H${width - padding}`} fill="none" stroke="#88887f" strokeWidth="1.5" />
        <polyline points={points} fill="none" stroke="#7868f4" strokeWidth="3" strokeLinejoin="round" />
        <circle cx={padding + current.x * scale} cy={height - padding - current.y * scale} r="5" fill="#eaff61" stroke="#282828" strokeWidth="1.5" />
        <text x={width - padding - 16} y={height - 10} fontSize="11">x (m)</text>
        <text x="8" y={padding - 8} fontSize="11">y (m)</text>
      </svg>
    </section>
  );
}

function CalculationPanel({ calculation }) {
  if (calculation.error) {
    return <div className="form-error physics-error" role="alert">{calculation.error}</div>;
  }
  return null;
}

export default function SimulationPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(['glb', 'glbb', 'parabola'].includes(params.get('mode')) ? params.get('mode') : 'glb');
  const [glbInput, setGlbInput] = useState(() => ({
    x0: params.get('x0') ?? initialGlb.x0,
    v: params.get('v') ?? initialGlb.v,
    t: params.get('t') ?? initialGlb.t,
  }));
  const [glbbInput, setGlbbInput] = useState(() => ({
    x0: params.get('x0') ?? initialGlbb.x0,
    v0: params.get('v0') ?? initialGlbb.v0,
    a: params.get('a') ?? initialGlbb.a,
    t: params.get('t') ?? initialGlbb.t,
  }));
  const [parabolaInput, setParabolaInput] = useState(() => ({
    v0: params.get('v0') ?? initialParabola.v0,
    theta: params.get('theta') ?? initialParabola.theta,
    h0: params.get('h0') ?? initialParabola.h0,
    g: params.get('g') ?? initialParabola.g,
  }));
  const [calculatorInput, setCalculatorInput] = useState(initialCalculator);
  const [calculatorResult, setCalculatorResult] = useState(null);
  const [calculatorError, setCalculatorError] = useState('');
  const [unit, setUnit] = useState('m/s');
  const [braking, setBraking] = useState(false);
  const [comparison, setComparison] = useState(false);
  const [preset, setPreset] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);

  const calculation = useMemo(() => {
    try {
      if (mode === 'glb') {
        const x0 = parseLocalizedNumber(glbInput.x0, 'Posisi awal x₀');
        const enteredV = parseLocalizedNumber(glbInput.v, 'Kecepatan v');
        const v = unit === 'km/jam' ? enteredV / 3.6 : enteredV;
        const t = parseLocalizedNumber(glbInput.t, 'Waktu t');
        return { result: calculateGlb({ x0, v, t }) };
      }
      if (mode === 'glbb') {
        const x0 = parseLocalizedNumber(glbbInput.x0, 'Posisi awal x₀');
        const v0 = parseLocalizedNumber(glbbInput.v0, 'Kecepatan awal v₀');
        const a = parseLocalizedNumber(glbbInput.a, 'Percepatan a');
        const t = parseLocalizedNumber(glbbInput.t, 'Waktu t');
        const result = calculateGlbb({ x0, v0, a, t, braking });
        const compareResult = comparison
          ? calculateGlb({ x0, v: v0, t })
          : null;
        return { result, compareResult };
      }
      const v0 = parseLocalizedNumber(parabolaInput.v0, 'Kecepatan awal v₀');
      const theta = parseLocalizedNumber(parabolaInput.theta, 'Sudut θ');
      const h0 = parseLocalizedNumber(parabolaInput.h0, 'Ketinggian awal h₀');
      const g = parseLocalizedNumber(parabolaInput.g, 'Gravitasi g');
      return { result: calculateParabola({ v0, theta, h0, g }) };
    } catch (error) {
      return { error: error.message };
    }
  }, [mode, glbInput, glbbInput, parabolaInput, unit, braking, comparison]);

  const result = calculation.result;
  const duration = mode === 'glb' ? result?.t : mode === 'glbb' ? result?.actualTime : result?.flightTime;
  const animationSpeedup = Number.isFinite(duration) && duration > 5;
  const chartData = useMemo(() => {
    if (!result) return [];
    if (mode === 'glb') return sampleGlb(result, 31);
    if (mode === 'glbb') {
      const samples = sampleGlbb(result, 31);
      if (!calculation.compareResult) return samples;
      return samples.map((sample) => ({
        ...sample,
        glbPosition: calculation.compareResult.x0 + calculation.compareResult.v * sample.time,
        glbVelocity: calculation.compareResult.v,
        glbbPosition: sample.position,
      }));
    }
    return sampleParabola(result, 31);
  }, [result, mode, calculation.compareResult]);

  const inputKey = `${mode}|${JSON.stringify(glbInput)}|${JSON.stringify(glbbInput)}|${JSON.stringify(parabolaInput)}|${unit}|${braking}|${comparison}`;
  useEffect(() => {
    setRunning(false);
    setElapsed(0);
  }, [inputKey]);

  useEffect(() => {
    if (!running || !Number.isFinite(duration) || duration <= 0) return undefined;
    let previous = performance.now();
    const realDuration = animationSpeedup ? 5 : duration;
    const rate = duration / realDuration;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - previous) / 1000;
      previous = now;
      setElapsed((current) => Math.min(duration, current + delta * rate));
    }, 33);
    return () => window.clearInterval(timer);
  }, [running, duration, animationSpeedup]);

  useEffect(() => {
    if (running && Number.isFinite(duration) && elapsed >= duration) setRunning(false);
  }, [elapsed, duration, running]);

  function runSimulation() {
    if (!result) return;
    if (elapsed >= duration) setElapsed(0);
    setRunning(true);
  }

  function resetSimulation() {
    setRunning(false);
    setElapsed(0);
  }

  function changeUnit(nextUnit) {
    const factor = unit === 'm/s' ? 3.6 : 1 / 3.6;
    setGlbInput((current) => {
      try {
        const value = parseLocalizedNumber(current.v, 'Kecepatan v') * factor;
        return { ...current, v: String(Number(value.toFixed(5))) };
      } catch {
        return current;
      }
    });
    setUnit(nextUnit);
  }

  function applyPreset(value) {
    setPreset(value);
    setBraking(value === 'braking');
    const presets = {
      accelerated: { x0: '0', v0: '0', a: '2,5', t: '4' },
      decelerated: { x0: '0', v0: '20', a: '-2', t: '5' },
      freefall: { x0: '0', v0: '0', a: '9,8', t: '1' },
      braking: { x0: '0', v0: '20', a: '-4', t: '5' },
      reversal: { x0: '0', v0: '20', a: '-5', t: '6' },
    };
    if (presets[value]) setGlbbInput(presets[value]);
  }

  function calculateMissingValue(event) {
    event.preventDefault();
    setCalculatorError('');
    setCalculatorResult(null);
    try {
      const values = Object.fromEntries(Object.entries(calculatorInput).map(([key, value]) => [
        key,
        value.trim() === '' ? null : parseLocalizedNumber(value, `Besaran ${key}`),
      ]));
      setCalculatorResult(solveGlb(values));
    } catch (error) {
      setCalculatorError(error.message);
    }
  }

  const currentTime = Math.min(elapsed, duration || 0);
  const parabolaTableData = mode === 'parabola' && result ? sampleParabola(result, 11) : [];

  return (
    <div className="wrap page-wrap">
      <PageTitle
        eyebrow="PHYSICS PLAYGROUND"
        title="Saatnya bereksperimen."
        description="Masukkan parameter gerak, jalankan simulasi, lalu bandingkan hasil hitung dan visualisasinya."
      />

      <div className="sim-toolbar">
        <div className="mode-switch physics-mode-switch" role="group" aria-label="Pilih jenis simulasi">
          {[
            ['glb', 'GLB'],
            ['glbb', 'GLBB'],
            ['parabola', 'Parabola'],
          ].map(([value, label]) => (
            <button key={value} className={mode === value ? 'active' : ''} aria-pressed={mode === value} onClick={() => setMode(value)}>
              {label}
            </button>
          ))}
        </div>
        <span className="sim-note"><Activity size={15} /> Model ideal • Satuan SI</span>
      </div>

      <section className="physics-workspace">
        <section className="physics-card parameter-card">
          <span className="eyebrow"><SlidersHorizontal size={14} /> PARAMETER SIMULASI</span>
          <h2>{mode === 'glb' ? 'Gerak Lurus Beraturan' : mode === 'glbb' ? 'Gerak Lurus Berubah Beraturan' : 'Gerak Parabola'}</h2>
          {mode === 'glb' && (
            <>
              <Field label="Posisi awal" symbol="x₀" unit="m" value={glbInput.x0} onChange={(x0) => setGlbInput({ ...glbInput, x0 })} range="-1.000 sampai 1.000 m" />
              <div className="physics-field">
                <span>Kecepatan <b>(v)</b> <small>{unit}</small></span>
                <div className="unit-input">
                  <input type="text" inputMode="decimal" value={glbInput.v} onChange={(event) => setGlbInput({ ...glbInput, v: event.target.value })} aria-label={`Kecepatan v dalam ${unit}`} />
                  <select value={unit} onChange={(event) => changeUnit(event.target.value)} aria-label="Satuan kecepatan">
                    <option value="m/s">m/s</option>
                    <option value="km/jam">km/jam</option>
                  </select>
                </div>
                <small className="field-range">{unit === 'm/s' ? 'Rentang -100 sampai 100 m/s' : 'Rentang -360 sampai 360 km/jam'} • 1 m/s = 3,6 km/jam</small>
              </div>
              <Field label="Waktu" symbol="t" unit="s" value={glbInput.t} onChange={(t) => setGlbInput({ ...glbInput, t })} range="lebih dari 0 sampai 3.600 s" />
            </>
          )}
          {mode === 'glbb' && (
            <>
              <label className="physics-field">
                <span>Contoh gerak</span>
                <select value={preset} onChange={(event) => applyPreset(event.target.value)}>
                  <option value="">Pilih parameter manual</option>
                  <option value="accelerated">Motor dipercepat</option>
                  <option value="decelerated">Gerak diperlambat</option>
                  <option value="freefall">Jatuh bebas</option>
                  <option value="braking">Pengereman</option>
                  <option value="reversal">Benda berbalik arah</option>
                </select>
              </label>
              <Field label="Posisi awal" symbol="x₀" unit="m" value={glbbInput.x0} onChange={(x0) => setGlbbInput({ ...glbbInput, x0 })} range="-1.000 sampai 1.000 m" />
              <Field label="Kecepatan awal" symbol="v₀" unit="m/s" value={glbbInput.v0} onChange={(v0) => { setPreset(''); setGlbbInput({ ...glbbInput, v0 }); }} range="-100 sampai 100 m/s" />
              <Field label="Percepatan" symbol="a" unit="m/s²" value={glbbInput.a} onChange={(a) => { setPreset(''); setGlbbInput({ ...glbbInput, a }); }} range="-50 sampai 50 m/s²" />
              <Field label="Waktu" symbol="t" unit="s" value={glbbInput.t} onChange={(t) => { setPreset(''); setGlbbInput({ ...glbbInput, t }); }} range="lebih dari 0 sampai 3.600 s" />
              <label className="physics-check">
                <input type="checkbox" checked={braking} onChange={(event) => { setBraking(event.target.checked); setPreset(''); }} />
                <span>Mode pengereman — berhenti saat v = 0</span>
              </label>
              <label className="physics-check">
                <input type="checkbox" checked={comparison} onChange={(event) => setComparison(event.target.checked)} />
                <span>Bandingkan GLB dan GLBB dengan v₀ dan t yang sama</span>
              </label>
            </>
          )}
          {mode === 'parabola' && (
            <>
              <Field label="Kecepatan awal" symbol="v₀" unit="m/s" value={parabolaInput.v0} onChange={(v0) => setParabolaInput({ ...parabolaInput, v0 })} range="lebih dari 0 sampai 100 m/s" />
              <Field label="Sudut elevasi" symbol="θ" unit="°" value={parabolaInput.theta} onChange={(theta) => setParabolaInput({ ...parabolaInput, theta })} range="0° sampai 90°" />
              <Field label="Ketinggian awal" symbol="h₀" unit="m" value={parabolaInput.h0} onChange={(h0) => setParabolaInput({ ...parabolaInput, h0 })} range="0 sampai 1.000 m" />
              <Field label="Gravitasi" symbol="g" unit="m/s²" value={parabolaInput.g} onChange={(g) => setParabolaInput({ ...parabolaInput, g })} range="1 sampai 30 m/s²" />
              <p className="physics-hint">Arah vertikal ke atas positif; hambatan udara diabaikan.</p>
            </>
          )}
          <CalculationPanel calculation={calculation} />
        </section>

        <section className="physics-main">
          <div className="sim-card physics-animation-card">
            <div className="sim-card-head">
              <div><span className="eyebrow">VISUALISASI p5.js / {mode.toUpperCase()}</span><h2>Gerak benda</h2></div>
              <span className="live-tag"><i /> {running ? 'BERJALAN' : 'SIAP'}</span>
            </div>
            {result && (
              <Simulation
                mode={mode}
                glb={mode === 'glb' ? result : calculation.compareResult}
                glbb={mode === 'glbb' ? result : null}
                parabola={mode === 'parabola' ? result : null}
                elapsed={currentTime}
                comparison={comparison}
              />
            )}
            <div className="sim-controls physics-controls">
              <button className="button button-purple" onClick={runSimulation} disabled={!result}>
                <Play size={16} /> Jalankan
              </button>
              <button className="button button-plain" onClick={() => setRunning(false)} disabled={!running}>
                <Pause size={16} /> Jeda
              </button>
              <button className="button button-plain" onClick={resetSimulation}>
                <RotateCcw size={16} /> Ulangi
              </button>
              <span className="control-hint">
                Waktu fisika: {formatNumber(currentTime)} / {formatNumber(duration || 0)} s
              </span>
            </div>
            {animationSpeedup && <p className="physics-hint">Animasi dipercepat agar lebih nyaman diamati; waktu fisika tetap memakai durasi sebenarnya.</p>}
          </div>

          {result && mode === 'glb' && (
            <GlbOutput
              result={result}
              chartData={chartData}
              calculatorInput={calculatorInput}
              setCalculatorInput={setCalculatorInput}
              calculateMissingValue={calculateMissingValue}
              calculatorResult={calculatorResult}
              calculatorError={calculatorError}
            />
          )}
          {result && mode === 'glbb' && <GlbbOutput result={result} comparisonResult={calculation.compareResult} chartData={chartData} comparison={comparison} />}
          {result && mode === 'parabola' && <ParabolaOutput result={result} chartData={chartData} tableData={parabolaTableData} currentTime={currentTime} />}
        </section>
      </section>

      <section className="physics-card physics-guide">
        <span className="eyebrow">PETUNJUK</span>
        <p>Gunakan koma atau titik untuk angka desimal. Periksa satuan sebelum menjalankan simulasi. Posisi dan perpindahan memiliki tanda arah, sedangkan jarak selalu bernilai nonnegatif.</p>
      </section>
    </div>
  );
}

function GlbOutput({ result, chartData, calculatorInput, setCalculatorInput, calculateMissingValue, calculatorResult, calculatorError }) {
  const steps = [
    `Diketahui: v = ${formatNumber(result.v)} m/s dan t = ${formatNumber(result.t)} s; x₀ = ${formatNumber(result.x0)} m.`,
    'Rumus perpindahan: s = v × t.',
    `Substitusi: s = ${formatNumber(result.v)} × ${formatNumber(result.t)} = ${formatNumber(result.displacement)} m.`,
    `Posisi akhir: x = x₀ + s = ${formatNumber(result.x0)} + ${formatNumber(result.displacement)} = ${formatNumber(result.finalPosition)} m.`,
    `Jarak tempuh: |v| × t = ${formatNumber(result.distance)} m.`,
  ];
  return (
    <div className="physics-output">
      <section className="result-card physics-results">
        <span className="eyebrow">HASIL GLB</span>
        <div className="physics-metric-grid">
          <ResultMetric label="Perpindahan" value={result.displacement} unit="m" emphasis />
          <ResultMetric label="Posisi akhir" value={result.finalPosition} unit="m" />
          <ResultMetric label="Jarak tempuh" value={result.distance} unit="m" />
          <ResultMetric label="Kecepatan" value={result.v} unit="m/s" />
        </div>
        <DataTable
          headers={['Besaran', 'Simbol', 'Hasil', 'Satuan']}
          rows={[
            ['Waktu', 't', formatNumber(result.t), 's'],
            ['Perpindahan', 's', formatNumber(result.displacement), 'm'],
            ['Posisi akhir', 'x', formatNumber(result.finalPosition), 'm'],
            ['Jarak tempuh', 'd', formatNumber(result.distance), 'm'],
          ]}
        />
      </section>
      <div className="chart-grid physics-chart-grid">
        <ChartPanel title="Posisi terhadap waktu" data={chartData} lines={[{ key: 'position', name: 'Posisi x (m)', color: '#7868f4' }]} yLabel="Posisi (m)" />
        <ChartPanel title="Kecepatan terhadap waktu" data={chartData} lines={[{ key: 'velocity', name: 'Kecepatan v (m/s)', color: '#bd58d9' }]} yLabel="Kecepatan (m/s)" />
      </div>
      <Steps rows={steps} />
      <section className="physics-card calculator-card">
        <span className="eyebrow"><Calculator size={14} /> KALKULATOR GLB</span>
        <h3>Cari s, v, atau t</h3>
        <p>Isi dua besaran yang diketahui dan kosongkan satu besaran yang ingin dicari.</p>
        <form className="calculator-fields" onSubmit={calculateMissingValue}>
          {[
            ['s', 'Perpindahan s', 'm'],
            ['v', 'Kecepatan v', 'm/s'],
            ['t', 'Waktu t', 's'],
          ].map(([key, label, unit]) => (
            <label className="physics-field" key={key}>
              <span>{label} <small>{unit}</small></span>
              <input type="text" inputMode="decimal" value={calculatorInput[key]} onChange={(event) => setCalculatorInput({ ...calculatorInput, [key]: event.target.value })} />
            </label>
          ))}
          <button className="button button-dark" type="submit">Hitung <Calculator size={15} /></button>
        </form>
        {calculatorError && <p className="form-error" role="alert">{calculatorError}</p>}
        {calculatorResult && (
          <div className="answer-box" role="status">
            {calculatorResult.formula} = {formatNumber(calculatorResult.value)} {calculatorResult.target === 't' ? 's' : calculatorResult.target === 'v' ? 'm/s' : 'm'}
          </div>
        )}
      </section>
    </div>
  );
}

function GlbbOutput({ result, comparisonResult, chartData, comparison }) {
  const steps = [
    `Diketahui: v₀ = ${formatNumber(result.v0)} m/s, a = ${formatNumber(result.a)} m/s², t = ${formatNumber(result.requestedTime)} s.`,
    'Kecepatan akhir: v = v₀ + a × t.',
    `Perpindahan: s = v₀ × t + ½ × a × t² = ${formatNumber(result.displacement)} m.`,
    `Posisi akhir: x = x₀ + s = ${formatNumber(result.finalPosition)} m.`,
    result.turnedAround
      ? `Benda berbalik arah pada t = ${formatNumber(result.zeroVelocityTime)} s, x = ${formatNumber(result.zeroVelocityPosition)} m. Jarak dijumlahkan sebelum dan sesudah titik balik.`
      : `Jarak tempuh dihitung sepanjang lintasan: ${formatNumber(result.distance)} m.`,
    result.braking
      ? `Pengereman: waktu berhenti ${formatNumber(result.stoppingTime)} s; jarak pengereman ${formatNumber(result.brakingDistance ?? result.distance)} m.`
      : 'Jika a = 0, kecepatan tetap dan tidak ada pembagian dengan percepatan nol.',
  ];
  const rows = chartData.map((sample) => [
    `${formatNumber(sample.time)} s`,
    `${formatNumber(sample.position)} m`,
    `${formatNumber(sample.velocity)} m/s`,
    result.zeroVelocityTime !== null && Math.abs(sample.time - result.zeroVelocityTime) < 1e-6 ? 'v = 0' : '',
  ]);
  return (
    <div className="physics-output">
      <section className="result-card physics-results">
        <span className="eyebrow">HASIL GLBB</span>
        <div className="physics-metric-grid">
          <ResultMetric label="Perpindahan" value={result.displacement} unit="m" emphasis />
          <ResultMetric label="Jarak tempuh" value={result.distance} unit="m" />
          <ResultMetric label="Posisi akhir" value={result.finalPosition} unit="m" />
          <ResultMetric label="Kecepatan akhir" value={result.finalVelocity} unit="m/s" />
          {result.zeroVelocityTime !== null && <ResultMetric label="Waktu saat v = 0" value={result.zeroVelocityTime} unit="s" />}
          {result.braking && <ResultMetric label="Jarak pengereman" value={result.brakingDistance ?? result.distance} unit="m" />}
        </div>
        {comparison && comparisonResult && (
          <div className="comparison-summary">
            <b>Perbandingan pada waktu input yang sama</b>
            <span>GLB: x = {formatNumber(comparisonResult.finalPosition)} m</span>
            <span>GLBB: x = {formatNumber(result.finalPosition)} m</span>
          </div>
        )}
        <DataTable headers={['Waktu', 'Posisi x', 'Kecepatan v', 'Peristiwa']} rows={rows} />
      </section>
      <div className="chart-grid physics-chart-grid">
        <ChartPanel
          title={comparison ? 'Perbandingan posisi terhadap waktu' : 'Posisi terhadap waktu'}
          data={chartData}
          lines={comparison
            ? [{ key: 'glbPosition', name: 'GLB x (m)', color: '#7868f4' }, { key: 'glbbPosition', name: 'GLBB x (m)', color: '#a6b926' }]
            : [{ key: 'position', name: 'Posisi x (m)', color: '#7868f4' }]}
          yLabel="Posisi (m)"
        />
        <ChartPanel
          title={comparison ? 'Perbandingan kecepatan terhadap waktu' : 'Kecepatan terhadap waktu'}
          data={chartData}
          lines={comparison
            ? [{ key: 'glbVelocity', name: 'GLB v (m/s)', color: '#7868f4' }, { key: 'velocity', name: 'GLBB v (m/s)', color: '#bd58d9' }]
            : [{ key: 'velocity', name: 'Kecepatan v (m/s)', color: '#bd58d9' }]}
          yLabel="Kecepatan (m/s)"
        />
      </div>
      <Steps rows={steps} />
    </div>
  );
}

function ParabolaOutput({ result, chartData, tableData, currentTime }) {
  const currentRows = tableData.map((point) => [
    `${formatNumber(point.time)} s`,
    `${formatNumber(point.x)} m`,
    `${formatNumber(point.y)} m`,
    `${formatNumber(point.vx)} m/s`,
    `${formatNumber(point.vy)} m/s`,
  ]);
  const steps = [
    `Diketahui: v₀ = ${formatNumber(result.v0)} m/s, θ = ${formatNumber(result.theta)}°, h₀ = ${formatNumber(result.h0)} m, g = ${formatNumber(result.g)} m/s².`,
    `Komponen kecepatan: vₓ = ${formatNumber(result.vx)} m/s dan v₀ᵧ = ${formatNumber(result.v0y)} m/s.`,
    `Waktu ke puncak: tₚ = v₀ᵧ ÷ g = ${formatNumber(result.peakTime)} s.`,
    `Tinggi maksimum: hₘₐₖₛ = h₀ + v₀ᵧ² ÷ (2g) = ${formatNumber(result.maxHeight)} m.`,
    `Waktu di udara: T = (v₀ᵧ + √(v₀ᵧ² + 2gh₀)) ÷ g = ${formatNumber(result.flightTime)} s.`,
    `Jangkauan: R = vₓ × T = ${formatNumber(result.range)} m; laju saat menyentuh tanah = ${formatNumber(result.impactSpeed)} m/s.`,
  ];
  return (
    <div className="physics-output">
      <section className="result-card physics-results">
        <span className="eyebrow">HASIL GERAK PARABOLA</span>
        <div className="physics-metric-grid">
          <ResultMetric label="vₓ konstan" value={result.vx} unit="m/s" />
          <ResultMetric label="Kecepatan vertikal awal" value={result.v0y} unit="m/s" />
          <ResultMetric label="Waktu ke puncak" value={result.peakTime} unit="s" />
          <ResultMetric label="Tinggi maksimum" value={result.maxHeight} unit="m" emphasis />
          <ResultMetric label="Waktu di udara" value={result.flightTime} unit="s" />
          <ResultMetric label="Jangkauan" value={result.range} unit="m" />
          <ResultMetric label="Laju saat menyentuh tanah" value={result.impactSpeed} unit="m/s" />
        </div>
      </section>
      <TrajectoryChart result={result} data={chartData} currentTime={currentTime} />
      <Steps rows={steps} />
      <section className="physics-card">
        <span className="eyebrow">TABEL POSISI DAN KECEPATAN</span>
        <DataTable headers={['Waktu', 'Posisi x', 'Posisi y', 'vₓ', 'vᵧ']} rows={currentRows} />
      </section>
    </div>
  );
}
