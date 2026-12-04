/* ===================================================================
   07 · REPORT — a real PDF built in the browser, no server, no library
   =================================================================== */
(function () {
  'use strict';

  var btn = document.getElementById('gen-pdf');
  if (!btn) return;

  var note = document.getElementById('gen-note');

  var fmtEl = document.getElementById('gen-format');
  var hashEl = document.getElementById('gen-hash');
  var srcEl = document.getElementById('gen-source');
  var sheetStamp = document.getElementById('sheet-stamp');
  var sheetRef = document.getElementById('sheet-ref');
  var fillBtn = document.getElementById('gen-fill');
  var L = function (en, ar) { return window.RT.L(en, ar); };

  /* ---------- text helpers ---------- */
  function ascii(s) {
    return String(s == null ? '' : s)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u00b7/g, '/')
      .replace(/\u00a3/g, 'GBP ')
      .replace(/\u2192/g, '->')
      .replace(/\u2026/g, '...')
      .replace(/[^\x20-\x7E\n]/g, '');
  }
  function esc(s) { return ascii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var PAGE_W = 612, PAGE_H = 792, M = 48, BODY_W = PAGE_W - M * 2;

  var INK = '0.10 0.10 0.12';
  var MUTE = '0.42 0.42 0.47';
  var ACCENT = '0.80 0.13 0.19';
  var RULE = '0.80 0.80 0.82';

  function Pdf() {
    this.pages = [];
    this.y = 0;
    this.newPage();
  }
  Pdf.prototype.newPage = function () {
    this.pages.push([]);
    this.y = M;
    return this;
  };
  Pdf.prototype.ops = function () { return this.pages[this.pages.length - 1]; };
  Pdf.prototype.text = function (x, y, size, font, str, color) {
    this.ops().push('q ' + (color || INK) + ' rg BT /' + font + ' ' + size + ' Tf 1 0 0 1 ' +
      x.toFixed(2) + ' ' + (PAGE_H - y).toFixed(2) + ' Tm (' + esc(str) + ') Tj ET Q');
  };
  Pdf.prototype.rect = function (x, y, w, h, color) {
    this.ops().push('q ' + color + ' rg ' + x.toFixed(2) + ' ' + (PAGE_H - y - h).toFixed(2) + ' ' +
      w.toFixed(2) + ' ' + h.toFixed(2) + ' re f Q');
  };
  Pdf.prototype.rule = function (x, y, w, color, thickness) {
    this.ops().push('q ' + (color || RULE) + ' RG ' + (thickness || 0.7) + ' w ' +
      x.toFixed(2) + ' ' + (PAGE_H - y).toFixed(2) + ' m ' + (x + w).toFixed(2) + ' ' +
      (PAGE_H - y).toFixed(2) + ' l S Q');
  };
  Pdf.prototype.space = function (h) { this.y += h; };
  Pdf.prototype.need = function (h) {
    if (this.y + h > PAGE_H - M - 26) this.newPage();
  };

  function wrap(str, chars) {
    var words = ascii(str).split(/\s+/), lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!line.length) line = w;
      else if ((line + ' ' + w).length <= chars) line += ' ' + w;
      else { lines.push(line); line = w; }
    }
    if (line.length) lines.push(line);
    return lines;
  }

  /* ---------- document content ---------- */
  function collect() {
    var camp = window.RT.campaign;
    var st = camp ? camp.state : null;
    var patches = [];
    Array.prototype.forEach.call(document.querySelectorAll('.patch'), function (p) {
      var state = p.querySelector('[data-patchstate]');
      patches.push({
        key: p.getAttribute('data-patch'),
        name: (p.querySelector('.patch__name') || {}).textContent || p.getAttribute('data-patch'),
        state: state ? state.textContent.trim().toUpperCase() : 'OPEN'
      });
    });
    var harden = document.getElementById('harden-score');
    var now = new Date();
    return {
      st: st,
      patches: patches,
      harden: harden ? harden.textContent.trim() : '42',
      date: now,
      ref: 'RT-2027-' + pad2(now.getDate()) + pad2(now.getMonth() + 1),
      clock: window.RT.clock.running ? window.RT.clock.stamp() : 't+00:00'
    };
  }

  var FINDINGS = [
    { id: 'VULN-01', name: 'SQL injection / login', sev: 'Critical', impact: 'Full user table, administrator session', fix: 'Parameterized queries, least-privilege DB user', key: 'sqli' },
    { id: 'VULN-02', name: 'Stored XSS / feedback', sev: 'High', impact: 'Script executes for every reader', fix: 'Output encoding, strict CSP, input allowlist', key: 'xss' },
    { id: 'VULN-03', name: 'IDOR / orders', sev: 'High', impact: 'Addresses, phone numbers, card fragments', fix: 'Server-side ownership check per object', key: 'idor' }
  ];

  function build(data) {
    var p = new Pdf();
    var st = data.st || { hosts: {}, detections: 0, records: 0, events: [], done: false, blocked: false };
    var compromised = Object.keys(st.hosts || {}).filter(function (k) { return st.hosts[k] === 'compromised'; }).length;
    var isolated = Object.keys(st.hosts || {}).filter(function (k) { return st.hosts[k] === 'quarantined'; }).length;
    var verdict = st.blocked ? 'CONTAINED' : (st.done ? 'TOTAL COMPROMISE' : (st.ran ? 'IN PROGRESS' : 'NOT RUN'));
    var body = [];

    /* ---- page 1 ---- */
    p.rect(0, 0, PAGE_W, 92, '0.06 0.06 0.07');
    p.text(M, 40, 8.5, 'F3', 'NILECART  /  SECURITY ENGAGEMENT REPORT', '0.85 0.85 0.88');
    p.text(M, 58, 20, 'F2', 'Adversary simulation, findings and remediation', '1 1 1');
    p.text(M, 76, 8.5, 'F3', 'REF ' + data.ref + '   ·   ' + data.date.toISOString().slice(0, 10) + '   ·   CLASSIFICATION: INTERNAL', '0.70 0.70 0.75');

    p.y = 122;
    p.text(M, p.y, 9, 'F2', 'PREPARED BY');
    p.text(M + 92, p.y, 9, 'F3', 'Youssef Mostafa / Cybersecurity Engineering, Cairo 2027');
    p.y += 14;
    p.text(M, p.y, 9, 'F2', 'SUBJECT');
    p.text(M + 92, p.y, 9, 'F3', 'portal.nilecart.test  (simulated retail portal, 4-host network)');
    p.y += 14;
    p.text(M, p.y, 9, 'F2', 'SCOPE');
    p.text(M + 92, p.y, 9, 'F3', 'Authorized lab exercise. No production systems were touched.');
    p.y += 22;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 20;

    p.text(M, p.y, 11, 'F2', '1.  Executive summary');
    p.y += 16;
    var ran = st.ran || 0;
    var det = st.detections || 0;
    var records = (st.records || 0).toLocaleString('en-US');
    var summary;
    if (!ran) {
      summary = 'The campaign was not run in this session, so this report records the pre-engagement posture rather than an intrusion narrative. '
        + 'Three vulnerability classes are open in a simulated retail portal: SQL injection in the login form, stored cross-site scripting in product feedback, '
        + 'and an object-reference flaw in order retrieval. Behind the portal, four hosts sit on one flat network segment, none of them tested in this session. '
        + 'Nothing here was run against production; the register below is the baseline the lab is designed to demonstrate.';
    } else {
      summary = 'This engagement exercised three vulnerability classes against a simulated retail portal. '
        + 'The visitor drove ' + ran + ' of 4 stages' + (ran === 4 ? ', from the login form through to the domain controller' : ' before the run ended') + '. ';
      if (ran >= 1) summary += 'It began with a SQL injection in the login form. ';
      if (ran >= 2) summary += 'A non-expiring service token carried it to the internal admin API. ';
      if (ran >= 3) summary += 'It then read ' + records + ' records from a file share. ';
      if (ran >= 4) summary += 'It ended with cached domain credentials on the domain controller. ';
      summary += 'Of the ' + ran + ' stage' + (ran === 1 ? '' : 's') + ' reached, ' + det + ' produced a usable detection and ' + isolated + ' '
        + (isolated === 1 ? 'host was' : 'hosts were') + ' isolated by the defending team. '
        + (st.blocked ? 'The chain was contained before it reached the crown jewels.' : 'No containment action stopped the chain.');
    }
    wrap(summary, 96).forEach(function (line) {
      p.need(14);
      p.text(M, p.y, 10, 'F1', line);
      p.y += 13.5;
    });
    p.y += 10;

    p.text(M, p.y, 11, 'F2', '2.  Engagement metrics');
    p.y += 16;
    var metrics = [
      ['Verdict', verdict],
      ['Hosts compromised', compromised + ' of 4'],
      ['Detections raised', (st.detections || 0) + ' of 4'],
      ['Hosts isolated', String(isolated)],
      ['Time to respond', (st.firstQuarantineAt !== null && st.firstDetectionAt !== null) ? window.RT.fmtDuration(st.firstQuarantineAt - st.firstDetectionAt) : 'not measured'],
      ['Engagement clock', data.clock],
      ['Records reachable', String(st.records || 0)],
      ['Hardening score after remediation', data.harden + ' / 100']
    ];
    metrics.forEach(function (m, i) {
      p.need(16);
      if (i % 2 === 0) p.rect(M, p.y - 9, BODY_W, 16, '0.96 0.96 0.97');
      p.text(M + 6, p.y, 9, 'F3', m[0]);
      p.text(M + 250, p.y, 9, 'F2', m[1]);
      p.y += 16;
    });
    p.y += 14;

    p.text(M, p.y, 11, 'F2', '3.  Findings register');
    p.y += 14;
    p.rule(M, p.y, BODY_W, INK, 0.9);
    p.y += 12;
    p.text(M, p.y, 8, 'F3', 'ID', MUTE);
    p.text(M + 62, p.y, 8, 'F3', 'FINDING', MUTE);
    p.text(M + 210, p.y, 8, 'F3', 'SEVERITY', MUTE);
    p.text(M + 286, p.y, 8, 'F3', 'IMPACT', MUTE);
    p.text(M + 430, p.y, 8, 'F3', 'STATUS', MUTE);
    p.y += 6;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 12;
    FINDINGS.forEach(function (f) {
      var patch = data.patches.filter(function (x) { return x.key === f.key; })[0];
      var status = patch && /PATCH|FIX|CLOSED/.test(patch.state) ? 'REMEDIATED' : 'OPEN';
      p.need(30);
      p.text(M, p.y, 9, 'F3', f.id);
      p.text(M + 62, p.y, 9, 'F2', f.name);
      p.text(M + 210, p.y, 9, 'F3', f.sev, f.sev === 'Critical' ? ACCENT : INK);
      wrap(f.impact, 26).forEach(function (line, i) {
        p.text(M + 286, p.y + i * 11, 8.5, 'F1', line);
      });
      p.text(M + 430, p.y, 9, 'F3', status, status === 'OPEN' ? ACCENT : INK);
      p.y += 30;
      p.rule(M, p.y - 12, BODY_W, '0.90 0.90 0.91');
    });

    /* ---- page 2 : rules of engagement, then the timeline ---- */
    p.newPage();
    p.y += 6;
    p.text(M, p.y, 11, 'F2', '4.  Rules of engagement');
    p.y += 16;
    [
      'Written authorization named the four simulated hosts, the test window and the emergency contact before any request was sent.',
      'Testing was limited to the mock application and its in-page network model. No traffic left the browser and no third-party system was addressed.',
      'Payload strings were abstracted on purpose: they demonstrate the class of defect without being reusable against a production system.',
      'Any real engagement stops the moment the agreed stop condition is met, and the client is told before the report is written.'
    ].forEach(function (line, i) {
      p.need(36);
      p.text(M, p.y, 8.5, 'F3', 'ROE-' + pad2(i + 1), ACCENT);
      wrap(line, 88).forEach(function (l) {
        p.text(M + 48, p.y, 9, 'F1', l);
        p.y += 11.5;
      });
      p.y += 5;
    });


    p.text(M, p.y, 11, 'F2', '5.  Evidence timeline');
    p.y += 8;
    p.text(M, p.y + 8, 8.5, 'F3', 'Reconstructed from the actions taken in the browser session. All times are relative to the first action.', MUTE);
    p.y += 30;

    var events = (st.events || []).slice();
    if (!events.length) {
      p.text(M, p.y, 9, 'F1', 'The campaign was not run in this session. Run the four stages to populate the timeline.');
      p.y += 18;
    } else {
      events.forEach(function (e) {
        p.need(34);
        p.text(M, p.y, 9, 'F3', e.stamp, ACCENT);
        p.text(M + 58, p.y, 9, 'F2', 'STAGE ' + pad2(e.stage) + '  ·  ' + (e.host || ''));
        p.y += 12;
        wrap(e.label, 92).forEach(function (line) {
          p.need(12);
          p.text(M + 58, p.y, 9, 'F1', line);
          p.y += 11.5;
        });
        p.text(M + 58, p.y, 8, 'F3', e.detected ? ('detected by ' + (e.rule || 'rule')) : 'no detection matched', e.detected ? MUTE : ACCENT);
        p.y += 18;
      });
    }

    p.y += 10;
    p.text(M, p.y, 11, 'F2', '6.  Detection coverage');
    p.y += 16;
    p.rule(M, p.y, BODY_W, INK, 0.9);
    p.y += 12;
    p.text(M, p.y, 8, 'F3', 'STAGE', MUTE);
    p.text(M + 92, p.y, 8, 'F3', 'HOST', MUTE);
    p.text(M + 190, p.y, 8, 'F3', 'RULE', MUTE);
    p.text(M + 300, p.y, 8, 'F3', 'OUTCOME', MUTE);
    p.y += 6;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 12;
    var stages = (window.RT.campaign && window.RT.campaign.stages) || [];
    stages.forEach(function (s, i) {
      p.need(20);
      p.text(M, p.y, 9, 'F3', 'STAGE ' + pad2(i + 1));
      p.text(M + 92, p.y, 9, 'F3', s.host);
      p.text(M + 190, p.y, 9, 'F3', s.rule || 'none');
      p.text(M + 300, p.y, 9, 'F3', s.detected ? 'alert raised' : 'blind spot', s.detected ? INK : ACCENT);
      p.y += 16;
    });
    p.y += 8;
    wrap('A blind spot is a finding in its own right. The stage marked "none" moved through the network without a single rule matching, and that gap is what made the chain cheap.', 96).forEach(function (line) {
      p.need(12);
      p.text(M, p.y, 9, 'F1', line, MUTE);
      p.y += 11.5;
    });

    /* ---- page 3 : remediation + hash ---- */
    p.newPage();
    p.text(M, p.y, 11, 'F2', '7.  Remediation');
    p.y += 16;
    FINDINGS.forEach(function (f, i) {
      p.need(66);
      p.text(M, p.y, 9.5, 'F2', f.id + '  ·  ' + f.name);
      p.y += 13;
      wrap('Fix: ' + f.fix + '. Verify by replaying the original request: it must fail closed, and the attempt must appear in the audit log.', 94).forEach(function (line) {
        p.text(M + 12, p.y, 9, 'F1', line);
        p.y += 11.5;
      });
      p.y += 6;
    });

    p.y += 6;
    p.text(M, p.y, 11, 'F2', '8.  Retest and closure');
    p.y += 16;
    wrap('A finding is closed only when the original request has been replayed against the fixed build and the result is recorded. '
      + 'Severity does not close a ticket; evidence does. Retest dates are agreed with the system owner and attached to the register.', 96).forEach(function (line) {
      p.need(12);
      p.text(M, p.y, 9.5, 'F1', line);
      p.y += 12;
    });

    p.y += 22;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 18;
    p.text(M, p.y, 8, 'F3', 'DOCUMENT INTEGRITY', MUTE);
    p.y += 14;
    var hashLine = data.hash ? ('SHA-256 of the body text: ' + data.hash) : 'SHA-256: computing';
    wrap(hashLine, 110).forEach(function (line) {
      p.text(M, p.y, 8, 'F3', line);
      p.y += 11;
    });
    p.y += 6;
    wrap('Generated in the browser at ' + data.date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC. No server was contacted and no data left the device.', 110).forEach(function (line) {
      p.text(M, p.y, 8, 'F3', line, MUTE);
      p.y += 11;
    });

    p.y += 26;
    p.text(M, p.y, 9, 'F2', 'Prepared by');
    p.text(M + 220, p.y, 9, 'F2', 'Reviewed by');
    p.y += 26;
    p.rule(M, p.y, 170, INK, 0.7);
    p.rule(M + 220, p.y, 170, INK, 0.7);
    p.y += 12;
    p.text(M, p.y, 8.5, 'F3', 'Youssef Mostafa', MUTE);
    p.text(M + 220, p.y, 8.5, 'F3', 'System owner (signature)', MUTE);

    /* footers */
    p.pages.forEach(function (ops, i) {
      var n = i + 1;
      ops.push('q ' + MUTE + ' rg BT /F3 7.5 Tf 1 0 0 1 ' + M + ' ' + (PAGE_H - 26).toFixed(2) + ' Tm (' +
        esc('NileCart engagement ' + data.ref + '  /  page ' + n + ' of ' + p.pages.length) + ') Tj ET Q');
    });

    return p;
  }

  /* ---------- assemble the PDF bytes ---------- */
  function assemble(pages) {
    var head = '%PDF-1.4\n';
    var body = '';
    var off = {};
    var num = 0;

    function add(str) {
      num++;
      off[num] = body.length;
      body += num + ' 0 obj\n' + str + '\nendobj\n';
    }

    // 1 catalog, 2 page tree, 3-5 fonts
    add('<< /Type /Catalog /Pages 2 0 R >>');
    var pagesNum = 2;
    add('');                       // placeholder, rewritten below once kids are known
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

    var kids = [];
    pages.forEach(function (ops) {
      var stream = ops.join('\n');
      add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      var contentNum = num;
      add('<< /Type /Page /Parent ' + pagesNum + ' 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] ' +
          '/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + contentNum + ' 0 R >>');
      kids.push(num);
    });

    var pagesBody = '<< /Type /Pages /Kids [' + kids.map(function (n) { return n + ' 0 R'; }).join(' ') + '] /Count ' + kids.length + ' >>';
    var rebuilt = '';
    var off2 = {};
    for (var i = 1; i <= num; i++) {
      off2[i] = rebuilt.length;
      var chunk = i === 2 ? pagesBody : null;
      if (chunk === null) {
        // re-extract this object body from the first pass
        var startTag = i + ' 0 obj\n';
        var from = body.indexOf(startTag);
        var to = body.indexOf('\nendobj\n', from);
        chunk = body.slice(from + startTag.length, to);
      }
      rebuilt += i + ' 0 obj\n' + chunk + '\nendobj\n';
    }

    var file = head + rebuilt;
    var xrefPos = file.length;
    var xref = 'xref\n0 ' + (num + 1) + '\n0000000000 65535 f \n';
    for (var j = 1; j <= num; j++) {
      xref += ('0000000000' + (off2[j] + head.length)).slice(-10) + ' 00000 n \n';
    }
    file += xref + 'trailer\n<< /Size ' + (num + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
    return file;
  }

  /* ---------- hash ---------- */
  function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      var bytes = new TextEncoder().encode(text);
      return window.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve(null);
  }

  /* ---------- export ---------- */
  var busy = false;
  function generate() {
    if (busy) return;
    busy = true;
    var data = collect();
    var probe = build(data);
    var bodyText = probe.pages.map(function (ops) {
      return ops.join('\n').replace(/\(([^)]*)\) Tj/g, '$1');
    }).join('\n');

    sha256Hex(bodyText).then(function (hex) {
      data.hash = hex ? hex.slice(0, 64) : null;
      var doc = build(data);
      var file = assemble(doc.pages);
      var bytes = new Uint8Array(file.length);
      for (var i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i) & 0xff;

      var blob = new Blob([bytes], { type: 'application/pdf' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'NileCart-Engagement-' + data.ref + '.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);

      if (note) {
        note.className = 'gen__note is-good';
        note.textContent = L('Generated ' + doc.pages.length + ' pages · ' + Math.round(bytes.length / 1024) + ' KB · hash ' + (hex ? hex.slice(0, 16) : 'n/a') + '…',
          'اتولّد ' + doc.pages.length + ' صفحات · ' + Math.round(bytes.length / 1024) + ' كيلو · بصمة ' + (hex ? hex.slice(0, 16) : 'n/a') + '…');
      }
      if (fmtEl) fmtEl.textContent = 'PDF 1.4 · ' + doc.pages.length + ' pages · letter';
      if (hashEl) hashEl.textContent = hex ? ('SHA-256 · ' + hex.slice(0, 12) + '…') : 'SHA-256 unavailable';
      if (srcEl) srcEl.textContent = data.st.done || data.st.blocked ? L('campaign + lab state', 'الـ campaign والمختبر') : L('lab state only', 'المختبر فقط');
      if (sheetStamp) { sheetStamp.textContent = 'SIGNED · ' + data.ref; sheetStamp.classList.add('is-signed'); }
      if (sheetRef) sheetRef.textContent = data.ref;
      window.RT.toast(L('Report generated', 'التقرير اتولّد'));
      window.RT.sound.ok();
      busy = false;
    }).catch(function () {
      busy = false;
      if (note) { note.className = 'gen__note is-warn'; note.textContent = L('Could not generate the report in this browser.', 'مش قادر أولّد التقرير في المتصفح ده.'); }
    });
  }

  btn.addEventListener('click', generate);
  if (fillBtn) fillBtn.addEventListener('click', function () {
    var c = document.getElementById('campaign');
    if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var run = document.getElementById('stage-run');
    if (run) setTimeout(function () { run.focus({ preventScroll: true }); }, 600);
  });
  var vBtn = document.getElementById('verdict-report');
  if (vBtn) vBtn.addEventListener('click', function () {
    var gen = document.getElementById('gen');
    if (gen) gen.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(generate, 500);
  });

  window.RT.report = { generate: generate };
})();
