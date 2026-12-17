/**
 * FitnessKind Einheitlicher Service-Bot & Umfragen-Engine (FKUnifiedBot)
 * Arbeitet identisch in App/WebApp, WhatsApp und Telegram sowie als Entwurfs-Helfer fuer E-Mail.
 * Regeln:
 * - Bot gibt sich immer offen als automatischer Service-Bot zu erkennen (nie als Mensch).
 * - Antworten ausschließlich aus echten Cloud-/Studio-Daten (keine erfundenen Preise/Zeiten).
 * - Mitarbeiter-Uebernahme (ticket.botPaused) stoppt den Bot bis zur expliziten Freigabe.
 * - E-Mail: kein Fake-Bot; nur Entwurf/Freigabe oder explizit aktivierte Eingangsbestaetigung mit Ticket-ID.
 * - Keine UI-Emojis.
 */
(function (global) {
  "use strict";

  const BOT_DISPLAY_NAME = "FitnessKind Service-Bot (automatisch)";

  const DEFAULT_BOT_CONFIG = {
    enabled: true,
    greeting: "Willkommen beim FitnessKind Kundenservice. Ich bin der automatische FitnessKind Service-Bot. Wähle ein Thema oder schreibe dein Anliegen – bei Bedarf übernimmt ein Mitarbeiter.",
    officeHoursEnabled: true,
    officeDays: [1, 2, 3, 4, 5], // Mo-Fr
    officeStartHour: 8,
    officeEndHour: 20,
    draftOutsideOfficeHours: true,
    emailDraftEnabled: true,
    emailAutoAckEnabled: false,
    emailAutoAckText: "Vielen Dank für deine E-Mail an den FitnessKind Kundenservice. Dein Vorgang wurde unter der Ticket-ID {{ticket_id}} erfasst. Unser Team meldet sich zeitnah bei dir."
  };

  const MENU_ITEMS = [
    { key: "1", id: "anliegen", label: "Anliegen aufnehmen / Ticket erstellen", category: "Allgemein" },
    { key: "2", id: "beratung", label: "Trainingsplan-Beratung anfragen", category: "Training" },
    { key: "3", id: "zeiten", label: "Öffnungszeiten & Studios", category: "Studios" },
    { key: "4", id: "kurse", label: "Aktuelle Kurse ansehen", category: "Kurse" },
    { key: "5", id: "preise", label: "Tarife & Preise ansehen", category: "Vertrag" },
    { key: "6", id: "daten", label: "Datenänderung anfragen", category: "Stammdaten" },
    { key: "7", id: "status", label: "Mein Ticket-Status", category: "Allgemein" },
    { key: "8", id: "umfragen", label: "Aktuelle Umfragen", category: "Umfrage" },
    { key: "9", id: "mitarbeiter", label: "Direkt mit Mitarbeiter verbinden", category: "Allgemein" }
  ];

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBerlinDateTime(ts) {
    if (!ts) return "—";
    try {
      const d = new Date(Number(ts));
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr";
    } catch (_) {
      return "—";
    }
  }

  function getBerlinClock(nowMs) {
    const d = new Date(Number(nowMs || Date.now()));
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Berlin",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(d);
    const map = {};
    parts.forEach(p => { map[p.type] = p.value; });
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      day: dayMap[map.weekday] != null ? dayMap[map.weekday] : d.getDay(),
      hour: Number(map.hour || 0),
      minute: Number(map.minute || 0)
    };
  }

  function isWithinOfficeHours(cfg, nowMs) {
    const c = Object.assign({}, DEFAULT_BOT_CONFIG, cfg || {});
    if (!c.officeHoursEnabled) return true;
    const clk = getBerlinClock(nowMs);
    const days = Array.isArray(c.officeDays) ? c.officeDays : [1, 2, 3, 4, 5];
    if (!days.includes(clk.day)) return false;
    return clk.hour >= Number(c.officeStartHour || 8) && clk.hour < Number(c.officeEndHour || 20);
  }

  function formatMenuText(cfg) {
    const c = Object.assign({}, DEFAULT_BOT_CONFIG, cfg || {});
    const lines = [c.greeting, "", "Menü (Antworte mit Nummer oder Stichwort):"];
    MENU_ITEMS.forEach(item => {
      lines.push(`${item.key}. ${item.label}`);
    });
    return lines.join("\n");
  }

  function detectIntent(rawText) {
    const t = String(rawText || "").trim();
    const low = t.toLowerCase();
    if (!t || /^(hallo|hi|hey|start|menu|menü|hilfe|help|\/start)$/i.test(low)) return { intent: "menu", category: "Allgemein" };
    if (/^1$|\b(anliegen|beschwerde|frage|problem|ticket erstellen)\b/i.test(low)) return { intent: "anliegen", category: "Allgemein" };
    if (/^2$|\b(trainingsplan|beratung|coach|trainertermin|einweisung)\b/i.test(low)) return { intent: "beratung", category: "Training" };
    if (/^3$|\b(öffnungszeit|oeffnungszeit|wann offen|wann auf|studio|adresse|standort)\b/i.test(low)) return { intent: "zeiten", category: "Studios" };
    if (/^4$|\b(kurs|kurse|kursplan|yoga|pilates|spinning|zumba)\b/i.test(low)) return { intent: "kurse", category: "Kurse" };
    if (/^5$|\b(preis|preise|tarif|tarife|kosten|mitgliedschaft|vertrag|beitrag|abo)\b/i.test(low)) return { intent: "preise", category: "Vertrag" };
    if (/^6$|\b(datenänderung|datenaenderung|adresse ändern|iban|konto|telefon|name ändern|email ändern)\b/i.test(low)) return { intent: "daten", category: "Stammdaten" };
    if (/^7$|\b(status|mein ticket|ticket-status|ticketstatus|vorgang)\b/i.test(low)) return { intent: "status", category: "Allgemein" };
    if (/^8$|\b(umfrage|umfragen|abstimmen|abstimmung|poll)\b/i.test(low)) return { intent: "umfragen", category: "Umfrage" };
    if (/^9$|\b(mitarbeiter|mensch|team|berater|support sprechen|echter)\b/i.test(low)) return { intent: "mitarbeiter", category: "Allgemein" };
    return { intent: "unknown", category: "Allgemein" };
  }

  function buildReplyFromRealData(intentObj, context) {
    const ctx = context || {};
    const cfg = Object.assign({}, DEFAULT_BOT_CONFIG, ctx.botConfig || {});
    const studios = Array.isArray(ctx.studios) ? ctx.studios : [];
    const courses = Array.isArray(ctx.courses) ? ctx.courses : [];
    const memberships = Array.isArray(ctx.memberships) ? ctx.memberships : [];
    const customerTickets = Array.isArray(ctx.customerTickets) ? ctx.customerTickets : [];
    const activeSurveys = (Array.isArray(ctx.surveys) ? ctx.surveys : []).filter(s => s && s.status === "active" && (!s.expiresAt || Date.now() <= Number(s.expiresAt)));

    switch (intentObj.intent) {
      case "menu":
        return { text: formatMenuText(cfg), handoff: false, category: "Allgemein" };

      case "anliegen":
        return {
          text: `${BOT_DISPLAY_NAME}: Beschreibe bitte kurz dein Anliegen (z. B. Vertrag, Training, Studio, Zahlung). Ich ordne deine Nachricht direkt einem Ticket zu und leite sie an unser Team weiter.`,
          handoff: true,
          category: "Allgemein"
        };

      case "beratung":
        return {
          text: `${BOT_DISPLAY_NAME}: Deine Anfrage für eine Trainingsplan-Beratung wurde im Ticket (Kategorie: Training) aufgenommen. Bitte nenne dein Wunsch-Studio sowie 2–3 passende Terminvorschläge – ein Trainer bestätigt dir den Termin persönlich.`,
          handoff: true,
          category: "Training"
        };

      case "zeiten": {
        if (!studios.length) {
          return {
            text: `${BOT_DISPLAY_NAME}: Aktuell liegen in den zentralen Studio-Daten keine hinterlegten Öffnungszeiten vor. Ich übergebe deine Frage an einen Mitarbeiter, damit du eine verbindliche Auskunft erhältst.`,
            handoff: true,
            category: "Studios"
          };
        }
        const rows = studios.slice(0, 8).map(st => {
          if (typeof st === "string") return `- ${st}: Öffnungszeiten bitte im Studio-Profil oder direkt beim Team erfragen`;
          const name = st.name || st.displayName || "Studio";
          const hrs = st.openingHours || st.hours || "Öffnungszeiten nicht gepflegt";
          const addr = st.address ? ` (${st.address})` : "";
          return `- ${name}${addr}: ${hrs}`;
        });
        return {
          text: `${BOT_DISPLAY_NAME}: Aktuelle Studio-Daten aus den zentralen Inhalten:\n${rows.join("\n")}`,
          handoff: false,
          category: "Studios"
        };
      }

      case "kurse": {
        if (!courses.length) {
          return {
            text: `${BOT_DISPLAY_NAME}: Derzeit sind keine Kurse in den zentralen Cloud-Inhalten geladen. Ich leite deine Kurs-Anfrage an einen Mitarbeiter weiter.`,
            handoff: true,
            category: "Kurse"
          };
        }
        const rows = courses.slice(0, 8).map(c => {
          const title = c.title || c.name || "Kurs";
          const time = c.time || "Zeit folgt";
          const studio = c.studio || "Alle Studios";
          const trainer = c.trainer || c.instructor || "";
          return `- ${title} (${studio} · ${time}${trainer ? " · " + trainer : ""})`;
        });
        return {
          text: `${BOT_DISPLAY_NAME}: Aktuelle Kurse aus den zentralen Studio-Daten:\n${rows.join("\n")}`,
          handoff: false,
          category: "Kurse"
        };
      }

      case "preise": {
        if (!memberships.length) {
          return {
            text: `${BOT_DISPLAY_NAME}: Es sind aktuell keine Tarife aus den zentralen Inhalten geladen. Um keine falschen Preise zu nennen, übergebe ich deine Tarif-Anfrage direkt an einen Mitarbeiter.`,
            handoff: true,
            category: "Vertrag"
          };
        }
        const rows = memberships.slice(0, 8).map(m => {
          const name = m.name || m.title || "Tarif";
          const price = m.price != null ? `${Number(m.price).toFixed(2).replace(".", ",")} EUR/Monat` : "Preis auf Anfrage";
          const dur = m.minDuration || m.durationMonths ? ` · Laufzeit: ${m.minDuration || m.durationMonths} Mon.` : "";
          return `- ${name}: ${price}${dur}`;
        });
        return {
          text: `${BOT_DISPLAY_NAME}: Aktuelle Tarife aus den zentralen Studio-Daten:\n${rows.join("\n")}`,
          handoff: false,
          category: "Vertrag"
        };
      }

      case "daten":
        return {
          text: `${BOT_DISPLAY_NAME}: Für eine Datenänderung (z. B. Adresse, Telefonnummer, E-Mail oder SEPA-Mandat) schreibe bitte genau, welche Angabe geändert werden soll. Aus Sicherheitsgründen prüft und übernimmt ein Mitarbeiter die Änderung persönlich.`,
          handoff: true,
          category: "Stammdaten"
        };

      case "status": {
        if (!customerTickets.length) {
          return {
            text: `${BOT_DISPLAY_NAME}: Zu deinem Konto wurden aktuell keine offenen oder kürzlichen Kundenservice-Tickets gefunden.`,
            handoff: false,
            category: "Allgemein"
          };
        }
        const rows = customerTickets.slice(0, 5).map(tk => {
          const idLbl = tk.ticketNumber || tk.id;
          const stLbl = tk.status || "offen";
          const ass = tk.assignedToName ? ` · Zuständig: ${tk.assignedToName}` : "";
          return `- ${idLbl} [${tk.category || "Allgemein"}]: Status ${stLbl}${ass} (Stand: ${formatBerlinDateTime(tk.updatedAt || tk.lastActivityAt)})`;
        });
        return {
          text: `${BOT_DISPLAY_NAME}: Dein aktueller Ticket-Status:\n${rows.join("\n")}`,
          handoff: false,
          category: "Allgemein"
        };
      }

      case "umfragen": {
        if (!activeSurveys.length) {
          return {
            text: `${BOT_DISPLAY_NAME}: Aktuell läuft keine offene Umfrage.`,
            handoff: false,
            category: "Umfrage"
          };
        }
        const s = activeSurveys[0];
        const opts = (s.options || []).map((o, i) => `${i + 1}) ${o.label}`).join("\n");
        return {
          text: `${BOT_DISPLAY_NAME}: Aktuelle Umfrage:\n${s.question}\n${opts}\n\nStimme direkt über die Umfrage-Karte oder mit "STIMME ${s.id.slice(0, 6)} <Nummer>" ab.`,
          handoff: false,
          category: "Umfrage",
          surveyId: s.id
        };
      }

      case "mitarbeiter":
        return {
          text: `${BOT_DISPLAY_NAME}: Ich habe dein Ticket für das Kundenservice-Team markiert. Sobald ein Mitarbeiter übernimmt, pausiere ich automatisch in diesem Vorgang.`,
          handoff: true,
          category: "Allgemein"
        };

      default:
        return {
          text: `${BOT_DISPLAY_NAME}: Dazu habe ich keine sichere Antwort in den zentralen Studio-Daten. Ich habe dein Anliegen als Ticket aufgenommen und an unser Team übergeben, damit ein Mitarbeiter dir genau weiterhilft.`,
          handoff: true,
          category: "Allgemein"
        };
    }
  }

  /**
   * Einheitliche Verarbeitung einer eingehenden Kunden-Nachricht fuer App, WhatsApp, Telegram oder E-Mail.
   */
  async function processIncomingMessage(params) {
    const p = params || {};
    const medium = String(p.medium || "chat").toLowerCase();
    const cfg = Object.assign({}, DEFAULT_BOT_CONFIG, p.botConfig || {});
    const intentObj = detectIntent(p.text);
    const category = p.category || intentObj.category || "Allgemein";

    // 1. Immer zuerst einheitlich in support_tickets routen (inkl. 7-Tage-Regel!)
    let routeRes = p.existingTicket ? { ok: true, ticketId: p.existingTicket.id, ticket: p.existingTicket, action: "appended" } : null;
    if (!routeRes && global.FKCloud && typeof global.FKCloud.routeIncomingTicketMessage === "function") {
      routeRes = await global.FKCloud.routeIncomingTicketMessage({
        medium,
        senderAddress: p.senderAddress,
        senderPhone: p.senderPhone,
        telegramId: p.telegramId,
        customerUid: p.customerUid,
        customerName: p.customerName,
        category,
        subject: p.subject,
        text: p.text,
        mediaUrl: p.mediaUrl,
        mediaType: p.mediaType,
        mediaName: p.mediaName,
        senderRole: "customer"
      });
    }
    const ticket = (routeRes && routeRes.ticket) || { id: "", ticketNumber: "", botPaused: false };

    // 2. Falls Bot global deaktiviert oder durch Mitarbeiter im Ticket pausiert -> nicht antworten
    if (!cfg.enabled || ticket.botPaused) {
      return {
        ok: true,
        ticketId: ticket.id,
        ticket,
        routeAction: routeRes ? routeRes.action : "none",
        botMode: ticket.botPaused ? "paused_by_staff" : "disabled",
        replyText: ""
      };
    }

    const replyPlan = buildReplyFromRealData(intentObj, {
      botConfig: cfg,
      studios: p.studios,
      courses: p.courses,
      memberships: p.memberships,
      customerTickets: p.customerTickets,
      surveys: p.surveys
    });

    // 3. E-Mail: kein direkter Chat-Bot -> Entwurf zur Freigabe (oder explizite Eingangsbestaetigung)
    if (medium === "email") {
      const ackText = String(cfg.emailAutoAckText || DEFAULT_BOT_CONFIG.emailAutoAckText)
        .replace(/\{\{\s*ticket_id\s*\}\}/gi, ticket.ticketNumber || ticket.id || "—");
      let draft = null;
      if (cfg.emailDraftEnabled && global.FKCloud && typeof global.FKCloud.queueBotDraftForApproval === "function") {
        draft = await global.FKCloud.queueBotDraftForApproval({
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber || ticket.id,
          medium: "email",
          customerName: ticket.customerName || p.senderAddress || "Kunde",
          category: replyPlan.category || category,
          incomingText: p.text || "",
          suggestedReply: replyPlan.text,
          reason: "E-Mail-Entwurf (kein direkter E-Mail-Bot – Versand nur nach Mitarbeiter-Freigabe)"
        });
      }
      if (cfg.emailAutoAckEnabled && ticket.id && global.FKCloud && typeof global.FKCloud.sendUnifiedTicketReply === "function") {
        await global.FKCloud.sendUnifiedTicketReply({
          ticketId: ticket.id,
          text: ackText,
          medium: "email",
          senderRole: "bot"
        });
      }
      return {
        ok: true,
        ticketId: ticket.id,
        ticket,
        routeAction: routeRes ? routeRes.action : "created",
        botMode: cfg.emailAutoAckEnabled ? "email_ack_and_draft" : "email_draft_only",
        replyText: replyPlan.text,
        draft
      };
    }

    // 4. App, WhatsApp, Telegram: Pruefen ob ausserhalb Verwaltungszeiten -> Entwurf statt Auto-Versand
    const inOffice = isWithinOfficeHours(cfg, p.nowMs || Date.now());
    if (!inOffice && cfg.draftOutsideOfficeHours) {
      let draft = null;
      if (global.FKCloud && typeof global.FKCloud.queueBotDraftForApproval === "function") {
        draft = await global.FKCloud.queueBotDraftForApproval({
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber || ticket.id,
          medium,
          customerName: ticket.customerName || "Kunde",
          category: replyPlan.category || category,
          incomingText: p.text || "",
          suggestedReply: replyPlan.text,
          reason: "Außerhalb der Verwaltungszeiten – Entwurf zur Team-Freigabe vorgelegt"
        });
      }
      return {
        ok: true,
        ticketId: ticket.id,
        ticket,
        routeAction: routeRes ? routeRes.action : "created",
        botMode: "queued_draft_outside_hours",
        replyText: replyPlan.text,
        draft
      };
    }

    // 5. Direkte Bot-Antwort ueber dasselbe Medium senden
    if (ticket.id && global.FKCloud && typeof global.FKCloud.sendUnifiedTicketReply === "function") {
      await global.FKCloud.sendUnifiedTicketReply({
        ticketId: ticket.id,
        text: replyPlan.text,
        medium,
        senderRole: "bot",
        nextStatus: replyPlan.handoff ? "offen" : "wartet_auf_kunde"
      });
    }
    return {
      ok: true,
      ticketId: ticket.id,
      ticket,
      routeAction: routeRes ? routeRes.action : "created",
      botMode: "replied",
      replyText: replyPlan.text,
      handoff: replyPlan.handoff
    };
  }

  function computeSurveyStats(survey) {
    const s = survey || {};
    const options = Array.isArray(s.options) ? s.options : [];
    const votesObj = (s.votesByUser && typeof s.votesByUser === "object") ? s.votesByUser : {};
    const voteEntries = Object.entries(votesObj);
    const totalVotes = voteEntries.length;
    const optionStats = options.map(opt => {
      const matching = voteEntries.filter(([, v]) => v && v.optionId === opt.id);
      const count = matching.length;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      const voters = s.anonymous ? [] : matching.map(([, v]) => `${v.voterName || "Mitglied"} (${v.medium || "app"})`);
      return {
        id: opt.id,
        label: opt.label,
        count,
        pct,
        voters
      };
    });
    return { totalVotes, optionStats };
  }

  function renderSurveyBarChartHtml(survey, opts) {
    const o = opts || {};
    const s = survey || {};
    const stats = computeSurveyStats(s);
    const myVote = o.voterUid && s.votesByUser ? s.votesByUser[o.voterUid] : null;
    const canVote = !!o.interactive && s.status === "active" && (!s.expiresAt || Date.now() <= Number(s.expiresAt)) && (!myVote || s.allowVoteChange);
    const showBars = o.isAdmin || s.showResultsToParticipants !== false || !!myVote;
    const syncLbl = `Quelle: Cloud (bot_surveys) · Stand: ${formatBerlinDateTime(o.syncedAt || s.updatedAt || s.createdAt)}`;

    return `
      <div class="fk-survey-card" data-survey-id="${esc(s.id || "")}" style="border:1.5px solid #e5e7eb;border-radius:12px;padding:12px 14px;background:#fff;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <div style="font-weight:800;font-size:14px;color:#111827;">${esc(s.question || "Umfrage")}</div>
            <div style="font-size:11.5px;color:#6b7280;margin-top:2px;">
              Zielgruppe: ${esc(s.targetAudience || "alle")} · ${s.anonymous ? "Anonym" : "Mit Namen"} · ${s.allowVoteChange ? "Änderung erlaubt" : "1 Stimme fest"} · Status: <strong>${s.status === "active" ? "Aktiv" : "Beendet"}</strong>
            </div>
          </div>
          <div style="font-size:11.5px;color:#4b5563;text-align:right;">
            <strong>${stats.totalVotes} Stimmen</strong><br>
            <span>${esc(syncLbl)}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${stats.optionStats.map(opt => {
            const isMine = !!(myVote && myVote.optionId === opt.id);
            return `
              <div style="border:1px solid ${isMine ? "#dc2626" : "#e5e7eb"};border-radius:9px;padding:8px 10px;background:${isMine ? "#fef2f2" : "#f9fafb"};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
                  <div style="font-size:13px;font-weight:${isMine ? "800" : "600"};color:#111827;">
                    ${esc(opt.label)}${isMine ? " (Deine Stimme)" : ""}
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${showBars ? `<span style="font-size:12px;font-weight:700;color:#111827;">${opt.pct}% (${opt.count})</span>` : `<span style="font-size:11.5px;color:#6b7280;">Ergebnis verborgen</span>`}
                    ${canVote ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" data-survey-vote="${esc(s.id || "")}" data-option-id="${esc(opt.id)}" style="padding:3px 9px;font-size:11.5px;">${isMine ? "Gewählt" : "Abstimmen"}</button>` : ""}
                  </div>
                </div>
                ${showBars ? `
                  <div style="height:8px;border-radius:999px;background:#e5e7eb;overflow:hidden;">
                    <div style="height:100%;width:${opt.pct}%;background:${isMine ? "#dc2626" : "#2563eb"};transition:width .25s ease;"></div>
                  </div>` : ""}
                ${o.isAdmin && !s.anonymous && opt.voters.length ? `<div style="font-size:11px;color:#6b7280;margin-top:4px;">Teilnehmer: ${esc(opt.voters.join(", "))}</div>` : ""}
              </div>`;
          }).join("")}
        </div>
      </div>`;
  }

  function exportSurveyToCsv(survey) {
    const s = survey || {};
    const stats = computeSurveyStats(s);
    const lines = [
      ["Frage", "Option", "Stimmen", "Prozent", "Status", "Zielgruppe", "Export-Zeitpunkt (Europe/Berlin)"].join(";")
    ];
    const ts = formatBerlinDateTime(Date.now());
    stats.optionStats.forEach(opt => {
      lines.push([
        `"${String(s.question || "").replace(/"/g, '""')}"`,
        `"${String(opt.label || "").replace(/"/g, '""')}"`,
        opt.count,
        `${opt.pct}%`,
        s.status || "active",
        s.targetAudience || "alle",
        `"${ts}"`
      ].join(";"));
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  global.FKUnifiedBot = {
    BOT_DISPLAY_NAME,
    DEFAULT_BOT_CONFIG,
    MENU_ITEMS,
    isWithinOfficeHours,
    formatMenuText,
    detectIntent,
    buildReplyFromRealData,
    processIncomingMessage,
    computeSurveyStats,
    renderSurveyBarChartHtml,
    exportSurveyToCsv
  };
})(window);
