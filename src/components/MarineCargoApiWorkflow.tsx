import { useState } from "react";
import { Download, Loader2, Ship } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

type Action =
  | "idf-details"
  | "quotation"
  | "initiate-payment"
  | "payment-status"
  | "issue-aki"
  | "download-aki"
  | "generate-mci"
  | "download-mci";

type ResultKey = "idf" | "quote" | "payment" | "status" | "aki" | "akiDownload" | "mci" | "mciDownload";

interface ApiResult {
  ok: boolean;
  status: number;
  data?: unknown;
  contentType?: string;
  isBase64?: boolean;
  error?: string;
}

interface ImporterDetails {
  address: string;
  contactPerson: string;
  email: string;
  telephone: string;
  PhyscalAdress: string;
  vessel: string;
  PortOfLoading: string;
  PortOfDischarge: string;
  finalDestination: string;
  City: string;
  Town: string;
}

const importerLabels: { key: keyof ImporterDetails; label: string; placeholder?: string }[] = [
  { key: "address", label: "Postal address" },
  { key: "contactPerson", label: "Contact person / company" },
  { key: "email", label: "Email", placeholder: "name@example.com" },
  { key: "telephone", label: "Telephone", placeholder: "+254..." },
  { key: "PhyscalAdress", label: "Physical address" },
  { key: "vessel", label: "Vessel", placeholder: "TBA" },
  { key: "PortOfLoading", label: "Port of loading" },
  { key: "PortOfDischarge", label: "Port of discharge" },
  { key: "finalDestination", label: "Final destination" },
  { key: "City", label: "City" },
  { key: "Town", label: "Town" },
];

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const MarineCargoApiWorkflow = () => {
  const [idfNumber, setIdfNumber] = useState("");
  const [agentsPin, setAgentsPin] = useState("");
  const [intermediaryCode, setIntermediaryCode] = useState("0");
  const [coverEffectiveDate, setCoverEffectiveDate] = useState(today);
  const [coverPeriodDays, setCoverPeriodDays] = useState("90");
  const [financingBank, setFinancingBank] = useState("");
  const [importer, setImporter] = useState<ImporterDetails>({
    address: "",
    contactPerson: "",
    email: "",
    telephone: "",
    PhyscalAdress: "",
    vessel: "",
    PortOfLoading: "",
    PortOfDischarge: "",
    finalDestination: "",
    City: "",
    Town: "",
  });
  const [policyBatchNo, setPolicyBatchNo] = useState("");
  const [akiCertificateNumber, setAkiCertificateNumber] = useState("");
  const [mciCertificateUrl, setMciCertificateUrl] = useState("");
  const [results, setResults] = useState<Partial<Record<ResultKey, ApiResult>>>({});
  const [busyAction, setBusyAction] = useState<Action | null>(null);
  const [error, setError] = useState("");

  const callApi = async (action: Action, payload: Record<string, unknown>, resultKey: ResultKey) => {
    setBusyAction(action);
    setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<ApiResult>("geminia-marine", {
        body: { action, payload },
      });
      if (invokeError) {
        throw new Error(invokeError.message);
      }
      if (!data) {
        throw new Error("Geminia returned an empty response");
      }
      if (!data.ok) {
        const detail = typeof data.data === "string"
          ? data.data
          : data.error || `Geminia request failed (HTTP ${data.status})`;
        throw new Error(detail);
      }
      setResults((current) => ({ ...current, [resultKey]: data }));
      return data;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The Geminia request failed");
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const downloadResult = (result: ApiResult, filename: string) => {
    if (!result.isBase64 || typeof result.data !== "string") return;
    const bytes = Uint8Array.from(atob(result.data), (character) => character.charCodeAt(0));
    const blob = new Blob([bytes], { type: result.contentType || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderResult = (key: ResultKey, title: string, downloadName?: string) => {
    const result = results[key];
    if (!result) return null;
    const shownData = result.isBase64 ? "[Certificate file is ready to download]" : result.data;
    return (
      <div className="mt-4 rounded-lg border border-border bg-muted/40 p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {result.isBase64 && downloadName && (
            <Button type="button" size="sm" variant="outline" onClick={() => downloadResult(result, downloadName)}>
              <Download className="mr-2 h-4 w-4" />
              Download file
            </Button>
          )}
        </div>
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
          {JSON.stringify(shownData, null, 2)}
        </pre>
      </div>
    );
  };

  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { type?: string; placeholder?: string; required?: boolean } = {},
  ) => (
    <div className="space-y-2" key={id}>
      <Label htmlFor={id}>{label}{options.required ? " *" : ""}</Label>
      <Input
        id={id}
        type={options.type || "text"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={options.placeholder}
        required={options.required}
      />
    </div>
  );

  const loading = busyAction !== null;

  return (
    <section className="bg-secondary/30 py-12 md:py-16">
      <div className="container max-w-5xl">
        <div className="mb-8 text-center">
          <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-semibold text-primary">
            <Ship className="h-4 w-4" />
            Online marine cover
          </span>
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">Get Marine Cargo Insurance</h2>
          <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
            Retrieve your IDF, request an IRA quotation, make payment through eCitizen, and manage your certificates.
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card md:p-7">
            <h3 className="text-lg font-bold text-foreground">1. Import Declaration Form</h3>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Enter the IDF and clearing agent KRA PIN to retrieve shipment details.</p>
            <div className="grid gap-4 md:grid-cols-2">
              {field("marine-idf", "IDF number", idfNumber, setIdfNumber, { required: true })}
              {field("marine-agent-pin", "Clearing agent KRA PIN", agentsPin, setAgentsPin, { required: true })}
            </div>
            <Button
              type="button"
              className="mt-5"
              disabled={loading || !idfNumber.trim() || !agentsPin.trim()}
              onClick={() => callApi("idf-details", { idf_number: idfNumber, agents_company_pin: agentsPin }, "idf")}
            >
              {busyAction === "idf-details" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Retrieve IDF details
            </Button>
            {renderResult("idf", "IDF response")}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card md:p-7">
            <h3 className="text-lg font-bold text-foreground">2. Request a quotation</h3>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Provide the cover and importer details required by Geminia.</p>
            <div className="mb-5 grid gap-4 md:grid-cols-3">
              {field("marine-intermediary", "Intermediary code", intermediaryCode, setIntermediaryCode, { required: true })}
              {field("marine-cover-date", "Cover effective date", coverEffectiveDate, setCoverEffectiveDate, { type: "date", required: true })}
              {field("marine-cover-days", "Cover period (days)", coverPeriodDays, setCoverPeriodDays, { type: "number", required: true })}
              {field("marine-financing-bank", "Financing bank", financingBank, setFinancingBank, { required: true })}
            </div>
            <h4 className="mb-3 font-semibold text-foreground">Importer and shipment</h4>
            <div className="grid gap-4 md:grid-cols-2">
              {importerLabels.map(({ key, label, placeholder }) =>
                field(`marine-importer-${key}`, label, importer[key], (value) => setImporter((current) => ({ ...current, [key]: value })), {
                  placeholder,
                  required: true,
                }),
              )}
            </div>
            <Button
              type="button"
              className="mt-5"
              disabled={loading || !idfNumber.trim() || !agentsPin.trim()}
              onClick={() =>
                callApi(
                  "quotation",
                  {
                    idf_number: idfNumber,
                    intermediaryCode,
                    coverEffectiveDate,
                    coverPeriodDays,
                    agents_company_pin: agentsPin,
                    financingBank,
                    importer,
                  },
                  "quote",
                )
              }
            >
              {busyAction === "quotation" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Get quotation
            </Button>
            {renderResult("quote", "Quotation response")}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card md:p-7">
            <h3 className="text-lg font-bold text-foreground">3. Payment</h3>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Initiate payment for this IDF and check payment or policy conversion status.</p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={loading || !idfNumber.trim()}
                onClick={() => callApi("initiate-payment", { idf_number: idfNumber }, "payment")}
              >
                {busyAction === "initiate-payment" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Pay through eCitizen
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading || !idfNumber.trim()}
                onClick={() => callApi("payment-status", { idf_number: idfNumber }, "status")}
              >
                {busyAction === "payment-status" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Check payment status
              </Button>
            </div>
            {renderResult("payment", "Payment initiation response")}
            {renderResult("status", "Payment status response")}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card md:p-7">
            <h3 className="text-lg font-bold text-foreground">4. Certificates</h3>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Issue or download an AKI certificate, then generate and download the IRA MCI certificate.</p>
            <div className="grid gap-4 md:grid-cols-2">
              {field("marine-batch-number", "Policy batch number", policyBatchNo, setPolicyBatchNo, { type: "number" })}
              {field("marine-aki-number", "AKI certificate number", akiCertificateNumber, setAkiCertificateNumber, { placeholder: "MC:..." })}
              {field("marine-mci-url", "MCI certificate URL", mciCertificateUrl, setMciCertificateUrl)}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={loading || !policyBatchNo.trim()}
                onClick={() => callApi("issue-aki", { policyBatchNo: Number(policyBatchNo) }, "aki")}
              >
                {busyAction === "issue-aki" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Issue AKI certificate
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading || !akiCertificateNumber.trim()}
                onClick={() => callApi("download-aki", { certificateNumber: akiCertificateNumber }, "akiDownload")}
              >
                {busyAction === "download-aki" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Download AKI
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading || !idfNumber.trim() || !agentsPin.trim() || !akiCertificateNumber.trim()}
                onClick={() =>
                  callApi(
                    "generate-mci",
                    { idf_number: idfNumber, agents_company_pin: agentsPin, aki_certificate_number: akiCertificateNumber },
                    "mci",
                  )
                }
              >
                {busyAction === "generate-mci" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Generate MCI certificate
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading || !mciCertificateUrl.trim()}
                onClick={() => callApi("download-mci", { certificate_url: mciCertificateUrl }, "mciDownload")}
              >
                {busyAction === "download-mci" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Download MCI
              </Button>
            </div>
            {renderResult("aki", "AKI issue response")}
            {renderResult("akiDownload", "AKI download response", "aki-certificate")}
            {renderResult("mci", "MCI generation response")}
            {renderResult("mciDownload", "MCI download response", "mci-certificate")}
          </section>
        </div>
      </div>
    </section>
  );
};

export default MarineCargoApiWorkflow;
