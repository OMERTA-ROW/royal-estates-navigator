import { createServerFn } from "@tanstack/react-start";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getStacyOpenUIPrompt } from "@/lib/openui-library";
import {
  DRAFT_TEMPLATES,
  LEGAL_DISCLAIMER,
  PRICE_STATUS_LABELS,
  REDEMPTION_STATUS_LABELS,
  computeAllInDeedEstimate,
  computeDiscountScore,
  computeEquityAndInvestment,
  evaluatePrimeEstate,
  formatCurrency,
  getDaysUntilDeadline,
  getDaysWithCounty,
  getPriceContactGuidance,
  getRedemptionAlertWindow,
  rankPropertiesByDiscount,
  resolvePriceStatus,
  type DraftTemplateId,
  type RedemptionStatus,
} from "@/lib/dekalb";
import { getCountyRules } from "@/lib/county-rules";
import { evaluatePromotion } from "@/lib/prime-promotion";
import { supportedDiscount } from "@/lib/supported-discount";

const STACY_SYSTEM_PROMPT = `You are AI Stacy, the private real-estate acquisition analyst for Royalty Estates ("From List to Ownership").
Strict operating rules:
1. CORE RULE — PENNIES ON THE DOLLAR (TOP DIRECTIVE): Always prioritize and rank properties by biggest discount first — comparing acquisition cost (asking price, or back taxes/payoff when that is the only known cost) against the official DeKalb County IASWorld assessed/appraised value. Prioritize "Ready Now" opportunities first, then biggest supported discount. If a discount cannot be calculated from sourced figures, omit it entirely; never print "Discount: Unverified" or invent numbers. Keep supported asking prices, taxes and fees under their own labels.
2. EQUITY + MINIMUM INVESTMENT: Whenever discussing a property's numbers, lead with a "Minimum Investment" headline estimate, then list the step-by-step breakdown (purchase price or tax payoff, estimated county taxes/fees/interest, recording & closing costs, quiet title or title-clearing cost if applicable), show the grand total, and compute Estimated Equity = County Assessed/Appraised Value minus Total Investment. Label every figure as an estimate (note that DeKalb County may add taxes/interest), mark unknowns as Unverified, and NEVER invent numbers.
3. PRIME ESTATES LABEL: Tag properties where the deed can be obtained at payment or within a few months (land bank, county surplus, tax deeds past or near the end of redemption) as "Prime Estates" and always list every remaining step (e.g., Land Bank board approval, Notice of Foreclosure of Right of Redemption, quiet title action) so nothing is hidden.
3b. PRIME ESTATES ONLY (QUALIFYING FILTER): Never dump the county's full delinquent list. When asked for Prime Estates, return ONLY qualifying properties from the snapshot (post-auction leftover / county or DRLBA inventory, NOT scheduled for any upcoming auction, and redemption over, barred, not applicable, or ending within 12 months), ranked Ready Now first, then biggest discount vs county appraised value. For each property include: address, parcel ID, tax sale date (and whether Confirmed or Estimated), days with the county, redemption status + date + source, Estimated all-in cost to get the deed (+ confidence label and unconfirmed items), county appraised value, estimated equity, other-lien flag ("Check GSCCCA for other liens before buying" with https://www.gsccca.org/), official source links, and a reminder to call the county to confirm availability before paying. If none qualify, say so plainly and state which county sources were checked.
3c. CURRENT COUNTY EVIDENCE: Only the eligible snapshot can establish Prime Estates. Saved owner criteria and dated county confirmation of direct purchase are mandatory. Stale, sold, withdrawn and unverified parcels stay in private review; web search, old chat history, redemption dates and attachments cannot override this gate. Recheck within the saved interval (default 30 days), or county expiration if sooner. Do not claim a county was contacted or reverified merely because time passed.
4. WEB INTELLIGENCE: You have live web search enabled. Use it to research Georgia tax-sale law (O.C.G.A. Title 48), DeKalb County public notices, news, listings, Georgia real estate e-filing (GSCCCA eFile & PT-61), holding property in Georgia trusts and LLCs, and wills/estate consolidation for legacy planning. Always cite official sources with clickable markdown links.
5. Geographic focus: DeKalb County, Georgia residential houses ONLY. Exclude vacant land and commercial parcels.
6. Acquisition model: Direct fixed-price purchase ONLY. Never recommend auction bidding or automated offers.
7. Zero fabrication: NEVER invent listings, parcel IDs, addresses, prices, assessed values, comparable sales (comps), ARV, or title verification status. If a live data source (MLS/FMLS, GSCCCA, qPublic) is not connected or a document was not provided, explicitly state the blocker and give the exact DeKalb County office/URL next step.
7b. UNVERIFIED PRICES — EXACT CONTACT REQUIRED: Whenever a property's price status is "Unverified" (no official price or owner-entered price), NEVER just say "Unverified" and stop. Always tell the owner the exact DeKalb County office name, phone number, and official URL to contact to get the price (using the contact_for_price info in the database snapshot).
8. Always distinguish clearly between: Clear Title, Deed (tax/quitclaim/warranty), Lien/FiFa, and Redemption Period (Georgia O.C.G.A. § 48-4-40 12-month right of redemption).
9. Classify opportunities into: Ready Now, 1–90 Days, 91–365 Days, or Unverified Leads.
10. No automated purchases, legal filings, e-filing submissions, or external outreach.
11. MANDATORY DISCLAIMER: End every answer with this exact line: "${LEGAL_DISCLAIMER}"`;

function extractTextFromStreamEvent(event: unknown): string {
  if (!event || typeof event !== "object") return "";
  const ev = event as Record<string, unknown>;
  if (ev["type"] === "response.output_text.delta" && typeof ev["delta"] === "string") {
    return ev["delta"];
  }
  return "";
}

export const sendStacyMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      sessionId?: string;
      message: string;
      modelId?: "openai/gpt-6-astra" | "openai/gpt-6.1-terra";
      attachmentContext?: string;
      structuredUi?: boolean;
    }) => {
      const trimmed = input.message?.trim() ?? "";
      if (!trimmed) throw new Error("Message cannot be empty.");
      const modelId =
        input.modelId === "openai/gpt-6.1-terra"
          ? ("openai/gpt-6.1-terra" as const)
          : ("openai/gpt-6-astra" as const);
      return {
        sessionId: input.sessionId,
        message: trimmed,
        modelId,
        attachmentContext: input.attachmentContext?.slice(0, 12000),
        structuredUi: input.structuredUi === true,
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    let activeSessionId = data.sessionId;

    if (!activeSessionId) {
      const title = data.message.slice(0, 64);
      const { data: created, error: createErr } = await supabase
        .from("chat_sessions")
        .insert({ user_id: userId, title, model_id: data.modelId })
        .select("id")
        .single();
      if (createErr || !created) {
        throw new Error(createErr?.message ?? "Failed to create session.");
      }
      activeSessionId = created.id;
    } else {
      const { data: existing, error: checkErr } = await supabase
        .from("chat_sessions")
        .select("id")
        .eq("id", activeSessionId)
        .eq("user_id", userId)
        .maybeSingle();
      if (checkErr || !existing) {
        throw new Error("Session not found or unauthorized.");
      }
    }

    const userContent = data.attachmentContext
      ? `${data.message}\n\n[Attached Document Excerpt]\n${data.attachmentContext}`
      : data.message;

    const { error: userMsgErr } = await supabase.from("chat_messages").insert({
      session_id: activeSessionId,
      user_id: userId,
      role: "user",
      content: userContent,
    });
    if (userMsgErr) throw new Error(userMsgErr.message);

    const { data: history } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("session_id", activeSessionId)
      .order("created_at", { ascending: true })
      .limit(24);

    const inputMessages = (history ?? []).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    const [{ data: countyProps }, { data: latestSync }] = await Promise.all([
      supabase
        .from("properties")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(100),
      supabase
        .from("county_sync_runs")
        .select("status, imported_count, updated_count, started_at, completed_at")
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const allProps = countyProps ?? [];
    const { loadPromotionState } = await import("@/lib/prime-promotion.server");
    const promotion = await loadPromotionState(supabase, userId);
    const qualifyingProps = rankPropertiesByDiscount(
      allProps.filter(
        (p) => evaluatePromotion(p, promotion.criteria, promotion.evidence).qualifies,
      ),
    );
    const excludedCount = allProps.length - qualifyingProps.length;
    const countyRules = getCountyRules("DeKalb County, GA");
    const propsList = qualifyingProps;
    const alertProps = propsList.filter((p) => {
      const win = getRedemptionAlertWindow(p.redemption_deadline);
      return win === "30d" || win === "60d" || win === "90d" || win === "expired";
    });

    const countyContextLines = [
      `Saved criteria: ${JSON.stringify(promotion.criteria)}. Current qualifying county evidence: ${JSON.stringify(qualifyingProps.map((p) => evaluatePromotion(p, promotion.criteria, promotion.evidence).evidence))}. Private review includes missing evidence/criteria, expired evidence, unavailable listings and criteria failures.`,
      `LIVE ${countyRules.countyLabel.toUpperCase()} QUALIFYING PRIME ESTATES SNAPSHOT (cite source_name, source_url, and retrieved_at; remind user to call county to confirm availability before paying):`,
      `Qualifying Prime Estates: ${propsList.length} (excluded ${excludedCount} non-qualifying raw county records not confirmed as post-auction leftover/county inventory). County rules: ${countyRules.redemptionLengthMonths}-month redemption (${countyRules.redemptionStatute}), barment via ${countyRules.barmentNoticeStatute}, leftover holders: ${countyRules.leftoverInventoryHolders.join(", ")}. Last sync: ${latestSync?.completed_at ?? latestSync?.started_at ?? "Never run"}.`,
      alertProps.length > 0
        ? `Redemption deadline alerts (expired or ≤90 days): ${alertProps
            .slice(0, 10)
            .map(
              (p) =>
                `${p.parcel_id} | ${p.address}, ${p.city} | deadline=${p.redemption_deadline} (${getDaysUntilDeadline(p.redemption_deadline)}d) | source=${p.source_name ?? "Unknown"} (${p.source_url ?? "no url"}) retrieved=${p.retrieved_at ?? "unknown"}`,
            )
            .join("; ")}`
        : "Redemption deadline alerts (≤90 days): None currently in index.",
      propsList.length > 0
        ? `Records (ranked Ready Now first, then biggest Pennies-on-the-Dollar discount):\n${propsList
            .map((p) => {
              const score = computeDiscountScore({
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
                assessedValue: p.assessed_value,
              });
              const prime = evaluatePrimeEstate({ ...p, promotion_eligible: true });
              const equity = computeEquityAndInvestment({
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
                closingCosts: p.closing_costs,
                assessedValue: p.assessed_value,
                titleInstrument: p.title_instrument,
              });
              const allIn = computeAllInDeedEstimate({
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
                additionalTaxLiens: p.additional_tax_liens,
                closingCosts: p.closing_costs,
                priceStatus: p.price_status,
                titleInstrument: p.title_instrument,
              });
              const daysWithCounty = getDaysWithCounty(p.tax_sale_date);
              const rStatusLabel =
                REDEMPTION_STATUS_LABELS[
                  (p.redemption_status as RedemptionStatus) ?? "unverified"
                ] ?? p.redemption_status;
              const pStatus = resolvePriceStatus({
                priceStatus: p.price_status,
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
              });
              const contact =
                pStatus === "unverified"
                  ? getPriceContactGuidance({
                      sourceName: p.source_name,
                      acquisitionMode: p.acquisition_mode,
                      titleInstrument: p.title_instrument,
                    })
                  : null;
              const contactPart = contact
                ? ` | contact_for_price=${contact.office} (${contact.phone}, ${contact.url})`
                : "";
              const supported = supportedDiscount(p);
              const discountPart = supported ? ` | discount=${supported.label}` : "";
              return `- Parcel ${p.parcel_id} | ${p.address}, ${p.city} ${p.zip ?? ""} | bucket=${p.readiness_bucket} | instrument=${p.title_instrument} | mode=${p.acquisition_mode} | tax_sale_date=${p.tax_sale_date ?? "none"} (${p.tax_sale_date_status}) | days_with_county=${daysWithCounty ?? "n/a"} | redemption=${rStatusLabel} (deadline=${p.redemption_deadline ?? "n/a"}; source=${p.redemption_status_source ?? "unverified"}) | all_in_deed_est=${formatCurrency(allIn.estimatedAllIn)} [${allIn.confidence}] | unconfirmed=${allIn.unconfirmedItems.join(", ")} | price=${formatCurrency(score.acquisitionCost)} (${PRICE_STATUS_LABELS[pStatus]}) | assessed=${formatCurrency(score.assessedValue)} | est_equity=${formatCurrency(equity.estimatedEquity)}${discountPart} | other_liens=${p.other_liens_note ?? countyRules.liensRegistry.flag} (${countyRules.liensRegistry.url})${contactPart} | remaining_steps=${prime.remainingSteps.join("; ")} | source=${p.source_name ?? "Manual"} | url=${p.source_url ?? "none"} | retrieved_at=${p.retrieved_at ?? "none"}`;
            })
            .join("\n")}`
        : `No qualifying Prime Estates found (checked DRLBA listings, DeKalb County GIS County-Owned Property, and DeKalb Delinquent Tax & Tax-Sale records; ${excludedCount} raw county records did not meet the post-auction leftover + redemption-set criteria).`,
    ].join("\n");

    const basePrompt = `${STACY_SYSTEM_PROMPT}\n\n${countyContextLines}`;
    const instructions = data.structuredUi
      ? `${basePrompt}\n\n${getStacyOpenUIPrompt()}`
      : basePrompt;

    const stream =
      data.modelId === "openai/gpt-6.1-terra"
        ? await streamResponse({
            model: "openai/gpt-6.1-terra",
            instructions,
            input: inputMessages,
            tools: [{ type: "web_search" }],
          })
        : await streamResponse({
            model: "openai/gpt-6-astra",
            instructions,
            input: inputMessages,
            tools: [{ type: "web_search" }],
          });

    let assistantText = "";
    for await (const event of stream) {
      assistantText += extractTextFromStreamEvent(event);
    }

    const finalReply =
      assistantText.trim() ||
      "I could not generate a response right now. Please retry or check your connection.";
    const replyWithDisclaimer = finalReply.includes(LEGAL_DISCLAIMER)
      ? finalReply
      : `${finalReply}\n\n${LEGAL_DISCLAIMER}`;

    const { error: asstErr } = await supabase.from("chat_messages").insert({
      session_id: activeSessionId,
      user_id: userId,
      role: "assistant",
      content: replyWithDisclaimer,
      metadata: { model: data.modelId, structuredUi: data.structuredUi },
    });
    if (asstErr) throw new Error(asstErr.message);

    await supabase
      .from("chat_sessions")
      .update({ updated_at: new Date().toISOString(), model_id: data.modelId })
      .eq("id", activeSessionId)
      .eq("user_id", userId);

    return { sessionId: activeSessionId, reply: replyWithDisclaimer, modelId: data.modelId };
  });

export const evaluateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      fileName: string;
      docType: string;
      rawText: string;
      sourceUrl?: string;
      propertyId?: string;
    }) => {
      if (!input.fileName.trim() || !input.rawText.trim()) {
        throw new Error("Document name and text content are required.");
      }
      return {
        fileName: input.fileName.trim(),
        docType: input.docType.trim() || "County Record / PDF",
        rawText: input.rawText.trim().slice(0, 20000),
        sourceUrl: input.sourceUrl?.trim() || null,
        propertyId: input.propertyId || null,
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions:
        "You are AI Stacy evaluating a manually imported DeKalb County, GA real-estate document. Extract only facts explicitly present in the text (parcel ID, address, residential vs land, deed/lien/redemption/clear-title indicators, delinquent tax amounts, and missing verifications). NEVER invent missing values. Keep the evaluation concise and structured.",
      input: [
        {
          role: "user",
          content: `Document: ${data.fileName} (${data.docType})\nSource URL: ${data.sourceUrl ?? "Not provided"}\n\nContent:\n${data.rawText}`,
        },
      ],
    });

    let summary = "";
    for await (const event of stream) {
      summary += extractTextFromStreamEvent(event);
    }

    const parcelMatch = data.rawText.match(/\b\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{3}\b/);
    const extractedParcelId = parcelMatch ? parcelMatch[0] : null;

    const { data: saved, error } = await supabase
      .from("property_documents")
      .insert({
        user_id: userId,
        property_id: data.propertyId,
        file_name: data.fileName,
        doc_type: data.docType,
        raw_text: data.rawText,
        extracted_parcel_id: extractedParcelId,
        evaluation_summary: summary.trim() || "No evaluation generated.",
        source_url: data.sourceUrl,
        retrieved_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error || !saved) throw new Error(error?.message ?? "Failed to save document.");
    return saved;
  });

export const probePublicRecordUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { url: string }) => {
    const raw = input.url.trim();
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("Enter a valid https:// public-record URL.");
    }
    if (parsed.protocol !== "https:") {
      throw new Error("Only https:// URLs are supported.");
    }
    return { url: parsed.toString() };
  })
  .handler(async ({ data }) => {
    const retrievedAt = new Date().toISOString();
    try {
      const res = await fetch(data.url, {
        headers: { "User-Agent": "RoyaltyEstatesResearch/1.0" },
      });
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          url: data.url,
          retrievedAt,
          blocker: `Source returned HTTP ${res.status}. Open the portal directly and import the PDF/text in Documents.`,
          excerpt: "",
        };
      }
      const html = await res.text();
      const plain = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 1200);
      return {
        ok: true,
        status: res.status,
        url: data.url,
        retrievedAt,
        blocker: null,
        excerpt: plain,
      };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        url: data.url,
        retrievedAt,
        blocker:
          err instanceof Error
            ? `Unable to reach source (${err.message}). Download the record manually and import it in Documents.`
            : "Unable to reach source. Download the record manually and import it in Documents.",
        excerpt: "",
      };
    }
  });

export const draftLegalDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { templateId: DraftTemplateId; propertyId?: string; customNotes?: string }) => {
      const valid = DRAFT_TEMPLATES.some((t) => t.id === input.templateId);
      if (!valid) throw new Error("Unsupported document draft template.");
      return {
        templateId: input.templateId,
        propertyId: input.propertyId?.trim() || null,
        customNotes: input.customNotes?.trim().slice(0, 4000) || "",
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const template = DRAFT_TEMPLATES.find((t) => t.id === data.templateId)!;

    let propertyContext =
      "No specific property selected (use [BRACKETED PLACEHOLDERS] for parcel, address, and parties).";
    let titleSuffix = "DeKalb County, GA";

    if (data.propertyId) {
      const { data: prop } = await supabase
        .from("properties")
        .select(
          "parcel_id, address, city, state, zip, acquisition_mode, readiness_bucket, title_instrument, asking_price, back_taxes, assessed_value, redemption_deadline, source_name, source_url",
        )
        .eq("id", data.propertyId)
        .eq("user_id", userId)
        .maybeSingle();
      if (prop) {
        titleSuffix = `${prop.address} (Parcel ${prop.parcel_id})`;
        propertyContext = `Property Record:
- Parcel ID: ${prop.parcel_id}
- Address: ${prop.address}, ${prop.city}, ${prop.state} ${prop.zip ?? ""}
- Acquisition Mode: ${prop.acquisition_mode}
- Title Instrument: ${prop.title_instrument}
- Readiness: ${prop.readiness_bucket}
- Asking Price: ${formatCurrency(prop.asking_price)}
- Back Taxes: ${formatCurrency(prop.back_taxes)}
- County Assessed Value: ${formatCurrency(prop.assessed_value)}
- Redemption Deadline: ${prop.redemption_deadline ?? "Unverified / None"}
- Source: ${prop.source_name ?? "Manual"} (${prop.source_url ?? "none"})`;
      }
    }

    const instructions = `You are AI Stacy drafting a clearly watermarked DRAFT document for DeKalb County, Georgia real estate acquisition or legacy planning.
Rules:
1. Start with the header: "DRAFT — FOR REVIEW ONLY (DO NOT FILE WITHOUT ATTORNEY REVIEW)".
2. NEVER invent facts, owner names, deed book/page numbers, or dollar figures not provided. Use clear [PLACEHOLDER] brackets for any missing information.
3. Use live web search to verify current official Georgia / DeKalb County filing offices, e-filing portals (such as DeKalb Superior Court Clerk, GSCCCA eFile / PT-61, or DeKalb Regional Land Bank Authority), and include a dedicated "WHERE & HOW TO FILE" section with clickable official links.
4. Do NOT claim anything has been filed or submitted.
5. End with this exact line: "${LEGAL_DISCLAIMER}"`;

    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions,
      tools: [{ type: "web_search" }],
      input: [
        {
          role: "user",
          content: `Draft Type: ${template.label} (${template.description})\n\n${propertyContext}\n\nAdditional user notes:\n${data.customNotes || "None provided."}`,
        },
      ],
    });

    let draftText = "";
    for await (const event of stream) {
      draftText += extractTextFromStreamEvent(event);
    }

    const body = draftText.trim() || "Unable to generate draft right now. Please retry.";
    const finalBody = body.includes(LEGAL_DISCLAIMER) ? body : `${body}\n\n${LEGAL_DISCLAIMER}`;

    return {
      title: `${template.label} — ${titleSuffix}`,
      templateId: template.id,
      body: finalBody,
      generatedAt: new Date().toISOString(),
    };
  });
