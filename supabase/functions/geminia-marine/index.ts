const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;

function jsonResponse(body: JsonRecord, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function requiredString(payload: JsonRecord, key: string): string {
  const value = payload[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${key} is required`);
  }
  return value.trim();
}

function getRequest(action: unknown, value: unknown): { endpoint: string; payload: JsonRecord } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("A request payload is required");
  }
  const payload = value as JsonRecord;

  switch (action) {
    case "idf-details":
      return {
        endpoint: "/api/get-idf-details",
        payload: {
          idf_number: requiredString(payload, "idf_number"),
          agents_company_pin: requiredString(payload, "agents_company_pin"),
        },
      };
    case "quotation": {
      const importerValue = payload.importer;
      if (!importerValue || typeof importerValue !== "object" || Array.isArray(importerValue)) {
        throw new Error("importer details are required");
      }
      const importer = importerValue as JsonRecord;
      const importerFields = [
        "address",
        "contactPerson",
        "email",
        "telephone",
        "PhyscalAdress",
        "vessel",
        "PortOfLoading",
        "PortOfDischarge",
        "finalDestination",
        "City",
        "Town",
      ];
      const normalizedImporter: JsonRecord = {};
      for (const field of importerFields) {
        normalizedImporter[field] = requiredString(importer, field);
      }

      const coverEffectiveDate = requiredString(payload, "coverEffectiveDate");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(coverEffectiveDate)) {
        throw new Error("coverEffectiveDate must use YYYY-MM-DD format");
      }
      const coverPeriodDays = requiredString(payload, "coverPeriodDays");
      if (!/^\d+$/.test(coverPeriodDays) || Number(coverPeriodDays) < 1) {
        throw new Error("coverPeriodDays must be a positive number");
      }

      const requestPayload: JsonRecord = {
        idf_number: requiredString(payload, "idf_number"),
        intermediaryCode: requiredString(payload, "intermediaryCode"),
        coverEffectiveDate,
        coverPeriodDays,
        agents_company_pin: requiredString(payload, "agents_company_pin"),
        importer: normalizedImporter,
      };
      requestPayload.financingBank = requiredString(payload, "financingBank");
      return { endpoint: "/api/get-quotation-by-idf", payload: requestPayload };
    }
    case "initiate-payment":
      return {
        endpoint: "/api/initiate-payment-by-idf",
        payload: { idf_number: requiredString(payload, "idf_number") },
      };
    case "payment-status":
      return {
        endpoint: "/api/payment-status-query",
        payload: { idf_number: requiredString(payload, "idf_number") },
      };
    case "issue-aki": {
      const policyBatchNo = Number(payload.policyBatchNo);
      if (!Number.isSafeInteger(policyBatchNo) || policyBatchNo < 1) {
        throw new Error("policyBatchNo must be a positive integer");
      }
      return {
        endpoint: "/api/request-marine-certificate-using-batchNo",
        payload: { policyBatchNo },
      };
    }
    case "download-aki":
      return {
        endpoint: "/api/download-marine-certificate",
        payload: { certificateNumber: requiredString(payload, "certificateNumber") },
      };
    case "generate-mci":
      return {
        endpoint: "/api/generate-ira-mci-certificate",
        payload: {
          idf_number: requiredString(payload, "idf_number"),
          agents_company_pin: requiredString(payload, "agents_company_pin"),
          aki_certificate_number: requiredString(payload, "aki_certificate_number"),
        },
      };
    case "download-mci":
      return {
        endpoint: "/api/download-mci-certificate",
        payload: { certificate_url: requiredString(payload, "certificate_url") },
      };
    default:
      throw new Error("Unsupported Geminia action");
  }
}

async function readResponseBody(response: Response): Promise<{
  data: unknown;
  contentType: string;
  isBase64: boolean;
}> {
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  if (contentType.includes("json")) {
    return { data: await response.json(), contentType, isBase64: false };
  }
  if (contentType.startsWith("text/")) {
    return { data: await response.text(), contentType, isBase64: false };
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)));
  }
  return { data: btoa(chunks.join("")), contentType, isBase64: true };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON" }, 400);
  }

  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "A JSON request body is required" }, 400);
    }

    const requestBody = body as JsonRecord;
    const request = getRequest(requestBody.action, requestBody.payload);
    const username = Deno.env.get("GEMINIA_API_USERNAME");
    const password = Deno.env.get("GEMINIA_API_PASSWORD");
    if (!username || !password) {
      return jsonResponse({ error: "Geminia API credentials are not configured" }, 503);
    }

    const baseUrl = (Deno.env.get("GEMINIA_BASE_URL") || "https://apitest.geminia.co.ke").replace(/\/+$/, "");
    if (!baseUrl.startsWith("https://")) {
      return jsonResponse({ error: "GEMINIA_BASE_URL must use HTTPS" }, 500);
    }

    const tokenResponse = await fetch(`${baseUrl}/api/generate-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName: username, password }),
    });
    const tokenBody = await tokenResponse.json();
    const token = tokenBody?.data?.token;
    if (!tokenResponse.ok || tokenBody?.success !== true || typeof token !== "string") {
      console.error("Geminia token request failed", tokenResponse.status);
      return jsonResponse({ error: "Geminia authentication failed", status: tokenResponse.status }, 502);
    }

    const apiResponse = await fetch(`${baseUrl}${request.endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request.payload),
    });
    const responseBody = await readResponseBody(apiResponse);

    return jsonResponse({
      ok: apiResponse.ok,
      status: apiResponse.status,
      ...responseBody,
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.endsWith("is required") ||
      error.message.includes("must use") ||
      error.message.includes("must be a positive") ||
      error.message === "Unsupported Geminia action" ||
      error.message === "A request payload is required" ||
      error.message === "importer details are required"
    )) {
      return jsonResponse({ error: error.message }, 400);
    }
    console.error("Geminia Marine API error:", error);
    return jsonResponse({ error: "Unable to contact Geminia Marine API" }, 502);
  }
});
