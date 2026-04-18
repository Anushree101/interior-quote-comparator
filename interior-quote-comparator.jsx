import { useState, useRef } from "react";

const INTERIOR_CATEGORIES = [
  "Kitchen",
  "Master Bedroom",
  "Children Bedroom",
  "TV Unit / Living",
  "Crockery",
  "Shoe Rack",
  "Pooja Unit",
  "Utility",
  "False Ceiling",
];

const CATEGORY_KEYS = [
  "kitchen",
  "masterBedroom",
  "childrenBedroom",
  "tvUnit",
  "crockery",
  "shoeRack",
  "poojaUnit",
  "utility",
  "falseCeiling",
];

const initialRequirements = CATEGORY_KEYS.reduce((acc, key) => {
  acc[key] = { needed: false, budget: "" };
  return acc;
}, {});

const STEPS = ["customer", "requirements", "upload", "results"];

// ── helpers ──────────────────────────────────────────────────────────────────

function fmt(n) {
  if (n == null || n === "" || n === "-") return "—";
  const num = parseFloat(String(n).replace(/,/g, ""));
  if (isNaN(num)) return n;
  return "₹" + num.toLocaleString("en-IN");
}

function pct(val, budget) {
  if (!budget || !val || val === "-") return null;
  const v = parseFloat(String(val).replace(/,/g, ""));
  const b = parseFloat(String(budget).replace(/,/g, ""));
  if (isNaN(v) || isNaN(b) || b === 0) return null;
  return ((v / b) * 100).toFixed(0);
}

// ── colour helpers ─────────────────────────────────────────────────────────

const BRAND_PALETTE = [
  { bg: "#e8f4fd", header: "#1a6fa8", accent: "#2196f3" },
  { bg: "#e8f8f0", header: "#1a7a45", accent: "#4caf50" },
  { bg: "#fdf3e8", header: "#a86a1a", accent: "#ff9800" },
  { bg: "#f3e8fd", header: "#6a1a8a", accent: "#9c27b0" },
];

// ── main component ────────────────────────────────────────────────────────

export default function App() {
  const [step, setStep] = useState(0);
  const [customer, setCustomer] = useState({ name: "", crmId: "", phone: "" });
  const [requirements, setRequirements] = useState(initialRequirements);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState("");
  const fileRef = useRef();
  const tableRef = useRef();

  // ── navigation ──────────────────────────────────────────────────────────

  const canNext = () => {
    if (step === 0) return customer.name.trim() && customer.phone.trim();
    if (step === 1) return CATEGORY_KEYS.some((k) => requirements[k].needed);
    if (step === 2) return files.length >= 1;
    return false;
  };

  const next = () => { if (canNext()) setStep((s) => s + 1); };
  const back = () => setStep((s) => s - 1);

  // ── requirement toggles ────────────────────────────────────────────────

  const toggleCat = (key) =>
    setRequirements((r) => ({
      ...r,
      [key]: { ...r[key], needed: !r[key].needed },
    }));

  const setBudget = (key, val) =>
    setRequirements((r) => ({
      ...r,
      [key]: { ...r[key], budget: val },
    }));

  // ── file handling ──────────────────────────────────────────────────────

  const handleFiles = (e) => {
    const picked = Array.from(e.target.files).filter(
      (f) => f.type === "application/pdf"
    );
    setFiles((prev) => {
      const names = prev.map((f) => f.name);
      return [...prev, ...picked.filter((f) => !names.includes(f.name))];
    });
  };

  const removeFile = (i) => setFiles((f) => f.filter((_, idx) => idx !== i));

  // ── PDF → base64 ──────────────────────────────────────────────────────

  const toB64 = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result.split(",")[1]);
      r.onerror = () => rej(new Error("Read failed"));
      r.readAsDataURL(file);
    });

  // ── AI extraction + comparison ─────────────────────────────────────────

  const analyse = async () => {
    setLoading(true);
    setError("");
    setProgress("Reading PDFs…");

    try {
      // Step 1: extract each PDF
      const brandData = [];
      for (let i = 0; i < files.length; i++) {
        setProgress(`Extracting data from "${files[i].name}" (${i + 1}/${files.length})…`);
        const b64 = await toB64(files[i]);

        const extractRes = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "claude-sonnet-4-20250514",
            max_tokens: 1000,
            messages: [
              {
                role: "user",
                content: [
                  { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } },
                  {
                    type: "text",
                    text: `You are an interior design quotation extractor. Extract the brand/company name and pricing data from this interior design quote PDF.

Return ONLY a JSON object (no markdown, no backticks) with this exact structure:
{
  "brandName": "Brand or Company name",
  "items": {
    "kitchen": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "masterBedroom": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "childrenBedroom": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "tvUnit": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "crockery": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "shoeRack": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "poojaUnit": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "utility": { "price": number or null, "material": "description or null", "gstIncluded": true/false },
    "falseCeiling": { "price": number or null, "material": "description or null", "gstIncluded": true/false }
  },
  "discount": number or null,
  "gst": number or null,
  "totalAmount": number or null,
  "finalAmount": number or null,
  "projectFee": number or null,
  "notes": "any important notes"
}

If GST is already included in prices, set gstIncluded true and gst to 0. If GST is 18% extra, calculate the GST-inclusive price for each item. Use null for items not found.`,
                  },
                ],
              },
            ],
          }),
        });

        const extractData = await extractRes.json();
        const rawText = extractData.content.map((c) => c.text || "").join("");
        let parsed;
        try {
          parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
        } catch {
          parsed = { brandName: files[i].name.replace(".pdf", ""), items: {}, notes: "Parse error" };
        }
        brandData.push(parsed);
      }

      // Step 2: AI comparison + recommendation
      setProgress("Running AI comparison & recommendation…");

      const neededCats = CATEGORY_KEYS.filter((k) => requirements[k].needed);
      const reqSummary = neededCats.map((k, i) => {
        const label = INTERIOR_CATEGORIES[CATEGORY_KEYS.indexOf(k)];
        const budget = requirements[k].budget;
        return `${label}: budget ₹${budget || "not specified"}`;
      }).join("\n");

      const brandSummary = brandData.map((b) => {
        const items = neededCats.map((k) => {
          const item = b.items?.[k];
          return `  ${INTERIOR_CATEGORIES[CATEGORY_KEYS.indexOf(k)]}: ₹${item?.price ?? "N/A"} - ${item?.material ?? "N/A"}`;
        }).join("\n");
        return `Brand: ${b.brandName}\n${items}\n  Final Amount (incl GST): ₹${b.finalAmount ?? b.totalAmount ?? "N/A"}`;
      }).join("\n\n");

      const recRes = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [
            {
              role: "user",
              content: `You are an expert interior design consultant. Based on the customer requirements and brand quotes below, provide a recommendation.

Customer: ${customer.name}
Requirements & Budgets:
${reqSummary}

Brand Quotes (all prices include GST):
${brandSummary}

Return ONLY a JSON object (no markdown, no backticks):
{
  "recommendedBrand": "brand name",
  "reason": "2-3 sentence explanation",
  "budgetFit": { "brandName": "within/over/under budget by X%" },
  "valueScore": { "brandName": 1-10 score },
  "warnings": ["any budget overrun warnings"],
  "summary": "one paragraph executive summary for the customer"
}`,
            },
          ],
        }),
      });

      const recData = await recRes.json();
      const recText = recData.content.map((c) => c.text || "").join("");
      let recommendation;
      try {
        recommendation = JSON.parse(recText.replace(/```json|```/g, "").trim());
      } catch {
        recommendation = { recommendedBrand: "See analysis", reason: recText, summary: recText };
      }

      setComparison({ brandData, recommendation, neededCats });
      setStep(3);
    } catch (e) {
      setError("Error: " + e.message);
    } finally {
      setLoading(false);
      setProgress("");
    }
  };

  // ── PDF download ──────────────────────────────────────────────────────

  const downloadPDF = () => {
    const win = window.open("", "_blank");
    const tableHTML = tableRef.current?.innerHTML || "";
    const { brandData, recommendation, neededCats } = comparison;
    const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

    win.document.write(`<!DOCTYPE html><html><head><title>Quote Comparison - ${customer.name}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #1a1a2e; padding: 24px; font-size: 11px; }
  .header { background: linear-gradient(135deg, #1a1a2e, #16213e); color: white; padding: 24px 32px; border-radius: 12px; margin-bottom: 24px; }
  .header h1 { font-size: 22px; font-weight: 700; letter-spacing: 1px; }
  .header .sub { font-size: 12px; opacity: 0.7; margin-top: 4px; }
  .meta { display: flex; gap: 32px; margin-top: 16px; }
  .meta-item label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; opacity: 0.6; }
  .meta-item p { font-size: 13px; font-weight: 600; margin-top: 2px; }
  .rec-box { background: linear-gradient(135deg, #e8f5e9, #f1f8e9); border: 2px solid #4caf50; border-radius: 10px; padding: 20px 24px; margin-bottom: 24px; }
  .rec-box h2 { color: #2e7d32; font-size: 14px; margin-bottom: 8px; }
  .rec-badge { display: inline-block; background: #4caf50; color: white; padding: 4px 12px; border-radius: 20px; font-weight: 700; font-size: 13px; margin-bottom: 8px; }
  .rec-text { color: #333; line-height: 1.6; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 10px; }
  th { background: #1a1a2e; color: white; padding: 10px 8px; text-align: center; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; }
  th.cat-col { text-align: left; background: #16213e; }
  td { padding: 8px; border: 1px solid #e0e0e0; vertical-align: top; }
  tr:nth-child(even) td { background: #f9f9f9; }
  .cat-cell { font-weight: 700; color: #1a1a2e; font-size: 10px; background: #f0f4ff; }
  .budget-cell { color: #666; font-size: 9px; }
  .price-cell { font-weight: 700; text-align: right; }
  .material-cell { color: #555; font-size: 9px; line-height: 1.4; }
  .over { color: #c62828; }
  .under { color: #2e7d32; }
  .total-row td { background: #1a1a2e; color: white; font-weight: 700; font-size: 11px; }
  .footer { text-align: center; color: #999; font-size: 9px; margin-top: 16px; border-top: 1px solid #eee; padding-top: 12px; }
  .ai-badge { display: inline-block; background: #7c4dff; color: white; padding: 2px 8px; border-radius: 10px; font-size: 8px; font-weight: 600; margin-left: 8px; }
</style></head><body>
<div class="header">
  <h1>🏠 Interior Quote Comparison Report</h1>
  <div class="sub">AI-Powered Analysis · ${today}</div>
  <div class="meta">
    <div class="meta-item"><label>Customer Name</label><p>${customer.name}</p></div>
    ${customer.crmId ? `<div class="meta-item"><label>CRM ID</label><p>${customer.crmId}</p></div>` : ""}
    <div class="meta-item"><label>Phone</label><p>${customer.phone}</p></div>
    <div class="meta-item"><label>Brands Compared</label><p>${brandData.length}</p></div>
  </div>
</div>

<div class="rec-box">
  <h2>🤖 AI Recommendation <span class="ai-badge">AI Suggested</span></h2>
  <div class="rec-badge">✓ ${recommendation.recommendedBrand}</div>
  <p class="rec-text"><strong>Why:</strong> ${recommendation.reason}</p>
  <p class="rec-text" style="margin-top:8px">${recommendation.summary || ""}</p>
</div>

<table>
  <thead>
    <tr>
      <th class="cat-col" style="width:120px">Category</th>
      <th style="width:80px">Customer Budget</th>
      ${brandData.map((b, i) => `<th colspan="2" style="background:${BRAND_PALETTE[i % 4].header}">${b.brandName}</th>`).join("")}
    </tr>
    <tr>
      <th class="cat-col"></th>
      <th></th>
      ${brandData.map(() => `<th>Price (incl GST)</th><th>Material / Scope</th>`).join("")}
    </tr>
  </thead>
  <tbody>
    ${neededCats.map((k) => {
      const label = INTERIOR_CATEGORIES[CATEGORY_KEYS.indexOf(k)];
      const budget = requirements[k].budget;
      return `<tr>
        <td class="cat-cell">${label}</td>
        <td class="budget-cell">${budget ? "₹" + Number(budget).toLocaleString("en-IN") : "—"}</td>
        ${brandData.map((b) => {
          const item = b.items?.[k];
          const price = item?.price;
          const gstPrice = price && !item?.gstIncluded ? Math.round(price * 1.18) : price;
          const isOver = budget && gstPrice && gstPrice > Number(budget);
          return `<td class="price-cell ${isOver ? "over" : "under"}">${gstPrice ? "₹" + Number(gstPrice).toLocaleString("en-IN") : "—"}</td>
          <td class="material-cell">${item?.material || "—"}</td>`;
        }).join("")}
      </tr>`;
    }).join("")}
    <tr class="total-row">
      <td>FINAL TOTAL</td>
      <td></td>
      ${brandData.map((b) => `<td colspan="2" style="text-align:center">${fmt(b.finalAmount ?? b.totalAmount)}</td>`).join("")}
    </tr>
  </tbody>
</table>

<div class="footer">
  This comparison was generated by AI. Prices include 18% GST where applicable. Final prices subject to site visit & measurement confirmation.
  <br/>Generated on ${today} · Powered by Anthropic Claude
</div>
</body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 500);
  };

  // ── render helpers ─────────────────────────────────────────────────────

  const StepDot = ({ i }) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div style={{
        width: 32, height: 32, borderRadius: "50%",
        background: step >= i ? "#6c63ff" : "#2a2a4a",
        border: step === i ? "3px solid #a29bff" : "3px solid transparent",
        display: "flex", alignItems: "center", justifyContent: "center",
        color: step >= i ? "white" : "#666", fontWeight: 700, fontSize: 13,
        transition: "all 0.3s",
      }}>{step > i ? "✓" : i + 1}</div>
      <span style={{ fontSize: 9, color: step === i ? "#a29bff" : "#555", textTransform: "uppercase", letterSpacing: 1 }}>
        {["Customer", "Needs", "Upload", "Results"][i]}
      </span>
    </div>
  );

  // ── STEP 0: Customer Info ──────────────────────────────────────────────

  const Step0 = () => (
    <div style={{ maxWidth: 520, margin: "0 auto" }}>
      <h2 style={{ color: "#a29bff", fontFamily: "'Playfair Display', serif", fontSize: 26, marginBottom: 8 }}>Customer Details</h2>
      <p style={{ color: "#888", marginBottom: 28, fontSize: 14 }}>Enter the customer's information before we begin the comparison.</p>
      {[
        { label: "Customer Name *", key: "name", placeholder: "e.g. Rajesh Kumar", type: "text" },
        { label: "CRM ID", key: "crmId", placeholder: "e.g. CRM-2024-0812", type: "text" },
        { label: "Phone Number *", key: "phone", placeholder: "e.g. +91 98765 43210", type: "tel" },
      ].map(({ label, key, placeholder, type }) => (
        <div key={key} style={{ marginBottom: 20 }}>
          <label style={{ display: "block", color: "#bbb", fontSize: 12, fontWeight: 600, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>{label}</label>
          <input
            type={type}
            value={customer[key]}
            onChange={(e) => setCustomer({ ...customer, [key]: e.target.value })}
            placeholder={placeholder}
            style={{
              width: "100%", padding: "12px 16px", background: "#1e1e3a",
              border: "1.5px solid #3a3a5c", borderRadius: 10, color: "white",
              fontSize: 15, outline: "none", transition: "border 0.2s",
            }}
            onFocus={(e) => e.target.style.border = "1.5px solid #6c63ff"}
            onBlur={(e) => e.target.style.border = "1.5px solid #3a3a5c"}
          />
        </div>
      ))}
    </div>
  );

  // ── STEP 1: Requirements ───────────────────────────────────────────────

  const Step1 = () => (
    <div style={{ maxWidth: 700, margin: "0 auto" }}>
      <h2 style={{ color: "#a29bff", fontFamily: "'Playfair Display', serif", fontSize: 26, marginBottom: 8 }}>Interior Requirements</h2>
      <p style={{ color: "#888", marginBottom: 24, fontSize: 14 }}>Select what the customer needs and set their budget for each item (optional).</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {CATEGORY_KEYS.map((key, i) => {
          const active = requirements[key].needed;
          return (
            <div key={key} style={{
              background: active ? "linear-gradient(135deg, #2d2b55, #1e1e3a)" : "#12122a",
              border: active ? "1.5px solid #6c63ff" : "1.5px solid #2a2a4a",
              borderRadius: 12, padding: "14px 16px", cursor: "pointer",
              transition: "all 0.2s",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: active ? 10 : 0 }}
                onClick={() => toggleCat(key)}>
                <div style={{
                  width: 22, height: 22, borderRadius: 6,
                  background: active ? "#6c63ff" : "#2a2a4a",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 13, transition: "all 0.2s", flexShrink: 0,
                }}>
                  {active ? "✓" : ""}
                </div>
                <span style={{ color: active ? "white" : "#666", fontWeight: 600, fontSize: 14 }}>
                  {INTERIOR_CATEGORIES[i]}
                </span>
              </div>
              {active && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                  <span style={{ color: "#888", fontSize: 12 }}>₹</span>
                  <input
                    type="number"
                    value={requirements[key].budget}
                    onChange={(e) => setBudget(key, e.target.value)}
                    placeholder="Max budget"
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      flex: 1, padding: "7px 10px", background: "#0e0e22",
                      border: "1px solid #3a3a5c", borderRadius: 7,
                      color: "white", fontSize: 13, outline: "none",
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  // ── STEP 2: Upload ─────────────────────────────────────────────────────

  const Step2 = () => {
    const [drag, setDrag] = useState(false);
    const handleDrop = (e) => {
      e.preventDefault();
      setDrag(false);
      const dropped = Array.from(e.dataTransfer.files).filter((f) => f.type === "application/pdf");
      setFiles((prev) => {
        const names = prev.map((f) => f.name);
        return [...prev, ...dropped.filter((f) => !names.includes(f.name))];
      });
    };
    return (
      <div style={{ maxWidth: 580, margin: "0 auto" }}>
        <h2 style={{ color: "#a29bff", fontFamily: "'Playfair Display', serif", fontSize: 26, marginBottom: 8 }}>Upload Brand Quotes</h2>
        <p style={{ color: "#888", marginBottom: 24, fontSize: 14 }}>Upload one PDF per brand. Our AI will extract and compare all data automatically.</p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current.click()}
          style={{
            border: `2px dashed ${drag ? "#6c63ff" : "#3a3a5c"}`,
            borderRadius: 16, padding: "40px 24px", textAlign: "center",
            cursor: "pointer", background: drag ? "#1e1e3a" : "transparent",
            transition: "all 0.2s", marginBottom: 20,
          }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📄</div>
          <p style={{ color: "#ccc", fontWeight: 600, fontSize: 16 }}>Drop PDF files here</p>
          <p style={{ color: "#666", fontSize: 13, marginTop: 4 }}>or click to browse · Multiple files supported</p>
          <input ref={fileRef} type="file" accept=".pdf" multiple onChange={handleFiles} style={{ display: "none" }} />
        </div>

        {files.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {files.map((f, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 12,
                background: "#1a1a30", borderRadius: 10, padding: "12px 16px",
                border: "1px solid #2a2a4a",
              }}>
                <div style={{ fontSize: 24 }}>📑</div>
                <div style={{ flex: 1 }}>
                  <p style={{ color: "white", fontWeight: 600, fontSize: 14 }}>{f.name}</p>
                  <p style={{ color: "#888", fontSize: 12 }}>{(f.size / 1024).toFixed(0)} KB · Brand {i + 1}</p>
                </div>
                <button onClick={() => removeFile(i)} style={{
                  background: "#2a1a1a", border: "1px solid #5c2a2a", borderRadius: 6,
                  color: "#ff6b6b", padding: "4px 10px", cursor: "pointer", fontSize: 12,
                }}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── STEP 3: Results ────────────────────────────────────────────────────

  const Step3 = () => {
    if (!comparison) return null;
    const { brandData, recommendation, neededCats } = comparison;

    const totalBudget = neededCats.reduce((sum, k) => {
      const b = parseFloat(requirements[k].budget || 0);
      return sum + (isNaN(b) ? 0 : b);
    }, 0);

    return (
      <div style={{ maxWidth: "100%", overflowX: "auto" }}>
        {/* Header */}
        <div style={{ marginBottom: 28, display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h2 style={{ color: "#a29bff", fontFamily: "'Playfair Display', serif", fontSize: 26, marginBottom: 4 }}>Comparison Results</h2>
            <p style={{ color: "#888", fontSize: 14 }}>Customer: <strong style={{ color: "white" }}>{customer.name}</strong>
              {customer.crmId && <span style={{ color: "#666" }}> · {customer.crmId}</span>}
              <span style={{ color: "#666" }}> · {customer.phone}</span>
            </p>
          </div>
          <button onClick={downloadPDF} style={{
            background: "linear-gradient(135deg, #6c63ff, #a29bff)",
            border: "none", borderRadius: 10, color: "white",
            padding: "12px 24px", cursor: "pointer", fontWeight: 700, fontSize: 14,
            display: "flex", alignItems: "center", gap: 8,
          }}>⬇ Download PDF Report</button>
        </div>

        {/* Recommendation Banner */}
        <div style={{
          background: "linear-gradient(135deg, #1a2e1a, #1e3a1e)",
          border: "1.5px solid #4caf50", borderRadius: 14,
          padding: "20px 24px", marginBottom: 28,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <span style={{ fontSize: 28 }}>🤖</span>
            <div>
              <p style={{ color: "#81c784", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>AI Recommendation</p>
              <p style={{ color: "white", fontSize: 20, fontWeight: 800, fontFamily: "'Playfair Display', serif" }}>
                {recommendation.recommendedBrand}
              </p>
            </div>
            <div style={{ marginLeft: "auto", background: "#4caf50", color: "white", padding: "6px 16px", borderRadius: 20, fontWeight: 700, fontSize: 13 }}>
              Best Pick ✓
            </div>
          </div>
          <p style={{ color: "#ccc", fontSize: 13, lineHeight: 1.7 }}>{recommendation.reason}</p>
          {recommendation.summary && (
            <p style={{ color: "#aaa", fontSize: 12, lineHeight: 1.6, marginTop: 8, borderTop: "1px solid #2a4a2a", paddingTop: 8 }}>
              {recommendation.summary}
            </p>
          )}
          {recommendation.warnings?.length > 0 && recommendation.warnings.map((w, i) => (
            <div key={i} style={{ background: "#2a1a00", border: "1px solid #ff9800", borderRadius: 6, padding: "6px 12px", marginTop: 8, color: "#ffb74d", fontSize: 12 }}>
              ⚠ {w}
            </div>
          ))}
        </div>

        {/* Comparison Table */}
        <div ref={tableRef} style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 700 }}>
            <thead>
              <tr>
                <th style={{ background: "#0e0e22", color: "#a29bff", padding: "12px 14px", textAlign: "left", fontSize: 11, textTransform: "uppercase", letterSpacing: 1, position: "sticky", left: 0, zIndex: 2, minWidth: 150 }}>Category</th>
                <th style={{ background: "#0e0e22", color: "#888", padding: "12px 14px", textAlign: "right", fontSize: 11, textTransform: "uppercase", letterSpacing: 1, minWidth: 110 }}>Your Budget</th>
                {brandData.map((b, i) => (
                  <th key={i} colSpan={2} style={{ background: BRAND_PALETTE[i % 4].header, color: "white", padding: "12px 14px", textAlign: "center", fontSize: 12, minWidth: 240 }}>
                    {b.brandName}
                    {b.brandName === recommendation.recommendedBrand && <span style={{ marginLeft: 6, fontSize: 10, background: "#4caf50", padding: "2px 8px", borderRadius: 10 }}>✓ Best</span>}
                  </th>
                ))}
              </tr>
              <tr>
                <th style={{ background: "#12122a", color: "#666", padding: "8px 14px", textAlign: "left", fontSize: 10, position: "sticky", left: 0, zIndex: 2 }}></th>
                <th style={{ background: "#12122a", color: "#666", padding: "8px 14px", textAlign: "right", fontSize: 10 }}>Max Budget</th>
                {brandData.map((_, i) => (
                  <>
                    <th key={`p${i}`} style={{ background: BRAND_PALETTE[i % 4].bg + "22", color: "#aaa", padding: "8px 14px", textAlign: "right", fontSize: 10 }}>Price (incl.GST)</th>
                    <th key={`m${i}`} style={{ background: BRAND_PALETTE[i % 4].bg + "22", color: "#aaa", padding: "8px 14px", textAlign: "left", fontSize: 10 }}>Material / Scope</th>
                  </>
                ))}
              </tr>
            </thead>
            <tbody>
              {neededCats.map((key, ri) => {
                const label = INTERIOR_CATEGORIES[CATEGORY_KEYS.indexOf(key)];
                const budget = requirements[key].budget;
                return (
                  <tr key={key} style={{ background: ri % 2 === 0 ? "#0f0f23" : "#12122e" }}>
                    <td style={{ padding: "12px 14px", fontWeight: 700, color: "#ddd", position: "sticky", left: 0, background: ri % 2 === 0 ? "#0f0f23" : "#12122e", zIndex: 1, borderRight: "1px solid #2a2a4a" }}>
                      {label}
                    </td>
                    <td style={{ padding: "12px 14px", textAlign: "right", color: "#888", fontFamily: "monospace" }}>
                      {budget ? "₹" + Number(budget).toLocaleString("en-IN") : "—"}
                    </td>
                    {brandData.map((b, bi) => {
                      const item = b.items?.[key];
                      const rawPrice = item?.price;
                      const gstPrice = rawPrice && !item?.gstIncluded ? Math.round(rawPrice * 1.18) : rawPrice;
                      const isOver = budget && gstPrice && gstPrice > Number(budget);
                      const isUnder = budget && gstPrice && gstPrice <= Number(budget);
                      const isRec = b.brandName === recommendation.recommendedBrand;
                      return (
                        <>
                          <td key={`p${bi}`} style={{
                            padding: "12px 14px", textAlign: "right", fontWeight: 700,
                            fontFamily: "monospace", fontSize: 14,
                            color: isOver ? "#ff6b6b" : isUnder ? "#69f0ae" : "#ccc",
                            borderLeft: isRec ? "3px solid #4caf50" : "none",
                          }}>
                            {gstPrice ? "₹" + Number(gstPrice).toLocaleString("en-IN") : "—"}
                            {isOver && <span style={{ display: "block", fontSize: 9, color: "#ff6b6b", fontFamily: "sans-serif" }}>↑ Over budget</span>}
                            {isUnder && <span style={{ display: "block", fontSize: 9, color: "#69f0ae", fontFamily: "sans-serif" }}>✓ Within budget</span>}
                          </td>
                          <td key={`m${bi}`} style={{ padding: "12px 14px", color: "#999", fontSize: 12, lineHeight: 1.5, maxWidth: 180 }}>
                            {item?.material || "—"}
                          </td>
                        </>
                      );
                    })}
                  </tr>
                );
              })}
              {/* Total row */}
              <tr style={{ background: "#0a0a1a" }}>
                <td style={{ padding: "14px 14px", fontWeight: 800, color: "#a29bff", position: "sticky", left: 0, background: "#0a0a1a", borderTop: "2px solid #3a3a5c", borderRight: "1px solid #2a2a4a" }}>FINAL TOTAL</td>
                <td style={{ padding: "14px 14px", textAlign: "right", color: "#666", fontWeight: 700, borderTop: "2px solid #3a3a5c" }}>
                  {totalBudget > 0 ? "₹" + totalBudget.toLocaleString("en-IN") : "—"}
                </td>
                {brandData.map((b, bi) => {
                  const final = b.finalAmount ?? b.totalAmount;
                  const isRec = b.brandName === recommendation.recommendedBrand;
                  return (
                    <>
                      <td key={`ft${bi}`} colSpan={2} style={{
                        padding: "14px 14px", textAlign: "center", fontWeight: 800,
                        fontSize: 16, fontFamily: "monospace",
                        color: isRec ? "#69f0ae" : "#fff",
                        borderTop: "2px solid #3a3a5c",
                        borderLeft: isRec ? "3px solid #4caf50" : "none",
                        background: isRec ? "#0a1a0a" : "transparent",
                      }}>
                        {fmt(final)}
                        {isRec && <span style={{ display: "block", fontSize: 10, color: "#4caf50", fontWeight: 600, fontFamily: "sans-serif" }}>🏆 Recommended</span>}
                      </td>
                    </>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Value Scores */}
        {recommendation.valueScore && Object.keys(recommendation.valueScore).length > 0 && (
          <div style={{ display: "flex", gap: 16, marginTop: 24, flexWrap: "wrap" }}>
            {Object.entries(recommendation.valueScore).map(([brand, score], i) => (
              <div key={i} style={{
                flex: 1, minWidth: 140, background: "#12122a", borderRadius: 12,
                padding: "16px 20px", border: `1.5px solid ${BRAND_PALETTE[i % 4].accent}44`,
              }}>
                <p style={{ color: "#888", fontSize: 11, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>Value Score</p>
                <p style={{ color: "white", fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{brand}</p>
                <div style={{ background: "#0a0a1a", borderRadius: 20, height: 8, overflow: "hidden" }}>
                  <div style={{ width: `${score * 10}%`, height: "100%", background: BRAND_PALETTE[i % 4].accent, borderRadius: 20, transition: "width 1s" }} />
                </div>
                <p style={{ color: BRAND_PALETTE[i % 4].accent, fontWeight: 700, marginTop: 6, fontSize: 20 }}>{score}<span style={{ fontSize: 12, color: "#666" }}>/10</span></p>
              </div>
            ))}
          </div>
        )}

        <p style={{ color: "#555", fontSize: 11, marginTop: 20, textAlign: "center" }}>
          ⚠ All prices include 18% GST where applicable. Final prices subject to site visit & measurement confirmation.
        </p>
      </div>
    );
  };

  // ── main render ────────────────────────────────────────────────────────

  return (
    <div style={{
      minHeight: "100vh", background: "#0a0a1a",
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif", color: "white",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />

      {/* Top bar */}
      <div style={{
        background: "linear-gradient(135deg, #1a1a3e, #0e0e2a)",
        borderBottom: "1px solid #2a2a4a", padding: "16px 32px",
        display: "flex", alignItems: "center", gap: 16,
      }}>
        <span style={{ fontSize: 28 }}>🏠</span>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 800, background: "linear-gradient(135deg, #a29bff, #6c63ff)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Interior Quote Comparator
          </h1>
          <p style={{ color: "#666", fontSize: 12 }}>AI-Powered · Multi-Brand · Instant Analysis</p>
        </div>
        <div style={{ marginLeft: "auto", background: "#1e1e3a", borderRadius: 20, padding: "6px 16px", border: "1px solid #3a3a5c" }}>
          <span style={{ color: "#888", fontSize: 12 }}>Powered by </span>
          <span style={{ color: "#a29bff", fontWeight: 700, fontSize: 12 }}>Claude AI</span>
        </div>
      </div>

      {/* Step progress */}
      <div style={{ padding: "24px 32px 0", maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0, marginBottom: 36 }}>
          {[0, 1, 2, 3].map((i) => (
            <>
              <StepDot key={i} i={i} />
              {i < 3 && <div key={`l${i}`} style={{ flex: 1, height: 2, background: step > i ? "#6c63ff" : "#2a2a4a", maxWidth: 80, transition: "background 0.3s" }} />}
            </>
          ))}
        </div>

        {/* Step content */}
        <div style={{ minHeight: 420 }}>
          {step === 0 && <Step0 />}
          {step === 1 && <Step1 />}
          {step === 2 && <Step2 />}
          {step === 3 && <Step3 />}
        </div>

        {/* Error */}
        {error && (
          <div style={{ background: "#2a0a0a", border: "1px solid #ff6b6b", borderRadius: 10, padding: "12px 16px", color: "#ff6b6b", fontSize: 13, marginTop: 16 }}>
            {error}
          </div>
        )}

        {/* Navigation */}
        {step < 3 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "28px 0 32px" }}>
            {step > 0 ? (
              <button onClick={back} style={{
                background: "transparent", border: "1.5px solid #3a3a5c", borderRadius: 10,
                color: "#888", padding: "12px 24px", cursor: "pointer", fontWeight: 600, fontSize: 14,
              }}>← Back</button>
            ) : <div />}

            {step < 2 ? (
              <button onClick={next} disabled={!canNext()} style={{
                background: canNext() ? "linear-gradient(135deg, #6c63ff, #a29bff)" : "#2a2a4a",
                border: "none", borderRadius: 10, color: canNext() ? "white" : "#555",
                padding: "12px 32px", cursor: canNext() ? "pointer" : "not-allowed",
                fontWeight: 700, fontSize: 14, transition: "all 0.2s",
              }}>Continue →</button>
            ) : (
              <button onClick={analyse} disabled={!canNext() || loading} style={{
                background: canNext() && !loading ? "linear-gradient(135deg, #6c63ff, #a29bff)" : "#2a2a4a",
                border: "none", borderRadius: 10, color: canNext() && !loading ? "white" : "#555",
                padding: "14px 36px", cursor: canNext() && !loading ? "pointer" : "not-allowed",
                fontWeight: 700, fontSize: 15, display: "flex", alignItems: "center", gap: 10, transition: "all 0.2s",
              }}>
                {loading ? (
                  <>
                    <span style={{ display: "inline-block", width: 18, height: 18, border: "2px solid #a29bff44", borderTop: "2px solid #a29bff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                    {progress || "Analysing…"}
                  </>
                ) : "🚀 Run AI Analysis"}
              </button>
            )}
          </div>
        )}

        {step === 3 && (
          <div style={{ display: "flex", justifyContent: "center", padding: "24px 0 32px" }}>
            <button onClick={() => { setStep(0); setComparison(null); setFiles([]); setCustomer({ name: "", crmId: "", phone: "" }); setRequirements(initialRequirements); }} style={{
              background: "transparent", border: "1.5px solid #3a3a5c", borderRadius: 10,
              color: "#888", padding: "12px 24px", cursor: "pointer", fontWeight: 600, fontSize: 14,
            }}>+ New Comparison</button>
          </div>
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
