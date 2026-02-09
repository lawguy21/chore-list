/**
 * invoice.js - Invoice Generation Module
 *
 * Handles invoice preview rendering, printing, PDF download, and sharing.
 * Depends on window.ChoreApp (from data.js) and works alongside window.ChoreUI (from ui.js).
 * html2pdf.js is loaded via CDN in the HTML.
 *
 * Global namespace: window.ChoreInvoice
 */

window.ChoreInvoice = (function () {
  'use strict';

  // ─────────────────────────────────────────────
  //  Internal state
  // ─────────────────────────────────────────────

  var currentInvoice = null;

  // ─────────────────────────────────────────────
  //  Helper: date formatting
  // ─────────────────────────────────────────────

  var MONTH_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  var MONTH_LONG = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  /**
   * Format an ISO date string as short date: "Feb 9"
   * @param {string} dateStr - e.g. "2026-02-09"
   * @returns {string}
   */
  function formatDate(dateStr) {
    var parts = dateStr.split('-');
    var month = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10);
    return MONTH_SHORT[month] + ' ' + day;
  }

  /**
   * Format an ISO date string as long date: "February 9, 2026"
   * @param {string} dateStr - e.g. "2026-02-09"
   * @returns {string}
   */
  function formatDateLong(dateStr) {
    var parts = dateStr.split('-');
    var year = parts[0];
    var month = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10);
    return MONTH_LONG[month] + ' ' + day + ', ' + year;
  }

  /**
   * Format a number as currency: "$1.00"
   * @param {number} amount
   * @returns {string}
   */
  function formatCurrency(amount) {
    return '$' + Number(amount).toFixed(2);
  }

  /**
   * Escape HTML special characters to prevent XSS.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  // ─────────────────────────────────────────────
  //  Toast helper
  // ─────────────────────────────────────────────

  /**
   * Show a toast notification.  Tries ChoreUI.showToast first, then falls
   * back to a simple implementation using the #toast element.
   *
   * @param {string} message
   * @param {string} [type] - "success", "error", or undefined (neutral)
   */
  function showToast(message, type) {
    if (typeof ChoreUI !== 'undefined' && typeof ChoreUI.showToast === 'function') {
      ChoreUI.showToast(message, type);
      return;
    }
    // Fallback implementation
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = 'show';
    if (type) toast.classList.add(type);
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      toast.className = '';
    }, 3000);
  }

  // ─────────────────────────────────────────────
  //  Build invoice HTML
  // ─────────────────────────────────────────────

  /**
   * Build the full inner HTML for the invoice preview given an invoice object.
   * @param {Object} invoice
   * @returns {string} HTML string
   */
  function buildInvoiceHTML(invoice) {
    var profile = (typeof ChoreApp !== 'undefined' && typeof ChoreApp.getProfile === 'function')
      ? ChoreApp.getProfile(invoice.kid)
      : null;

    var kidName = profile ? profile.name : (invoice.kid || 'Kid');
    var kidEmoji = profile ? (profile.emoji || '') : '';
    var kidDisplay = escapeHtml(kidName) + (kidEmoji ? ' ' + kidEmoji : '');

    var invoiceNumber = escapeHtml(invoice.id || 'INV-0000');
    var invoiceDate = invoice.date ? formatDateLong(invoice.date) : '';
    var isPaid = invoice.status === 'paid';

    // Build table rows
    var rowsHtml = '';
    var items = invoice.items || [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var itemDate = item.date ? formatDate(item.date) : '';
      var itemName = escapeHtml(item.choreName || '');
      var itemAmount = formatCurrency(item.amount || item.value || 0);
      rowsHtml +=
        '<tr>' +
          '<td>' + itemDate + '</td>' +
          '<td>' + itemName + '</td>' +
          '<td style="text-align:right">' + itemAmount + '</td>' +
        '</tr>';
    }

    var total = formatCurrency(invoice.total || 0);

    var statusHtml = isPaid
      ? '<span class="invoice-status paid">PAID</span>'
      : '<span class="invoice-status unpaid">AWAITING PAYMENT</span>';

    // If the invoice is unpaid, include a "Mark Paid" button (for parent use)
    var markPaidBtn = '';
    if (!isPaid) {
      markPaidBtn =
        '<button onclick="ChoreInvoice.markPaid(\'' + escapeHtml(invoice.id) + '\')" class="primary" style="margin-top:0.5rem;">' +
          'Mark as Paid' +
        '</button>';
    }

    var html =
      '<div id="invoice-content">' +
        '<div class="invoice-header">' +
          '<h1>CHORE INVOICE</h1>' +
          '<p class="invoice-number">Invoice #' + invoiceNumber + '</p>' +
        '</div>' +

        '<div class="invoice-meta">' +
          '<div class="invoice-from">' +
            '<strong>FROM:</strong><br>' +
            kidDisplay + '<br>' +
            'Chief Chore Officer' +
          '</div>' +
          '<div class="invoice-to">' +
            '<strong>TO:</strong><br>' +
            'The Management (Dad)<br>' +
            'Bank of Dad \uD83C\uDFE6' +
          '</div>' +
        '</div>' +

        '<div class="invoice-date">' +
          '<strong>Date:</strong> ' + invoiceDate + '<br>' +
          '<strong>Invoice #:</strong> ' + invoiceNumber +
        '</div>' +

        '<table class="invoice-table">' +
          '<thead>' +
            '<tr>' +
              '<th>Date</th>' +
              '<th>Chore</th>' +
              '<th style="text-align:right">Amount</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' +
            rowsHtml +
          '</tbody>' +
          '<tfoot>' +
            '<tr>' +
              '<td colspan="2"><strong>TOTAL</strong></td>' +
              '<td style="text-align:right"><strong>' + total + '</strong></td>' +
            '</tr>' +
          '</tfoot>' +
        '</table>' +

        '<div class="invoice-status-area">' +
          statusHtml +
          markPaidBtn +
        '</div>' +

        '<div class="invoice-footer">' +
          '<p>Payment Method: Bank of Dad \uD83C\uDFE6</p>' +
          '<p><em>Thank you for your hard work!</em></p>' +
        '</div>' +
      '</div>' +

      '<!-- Action buttons (hidden when printing) -->' +
      '<div class="invoice-actions no-print">' +
        '<button onclick="ChoreInvoice.print()">\uD83D\uDDA8\uFE0F Print</button>' +
        '<button onclick="ChoreInvoice.downloadPDF()">\uD83D\uDCE5 Download PDF</button>' +
        '<button onclick="ChoreInvoice.share()">\uD83D\uDCE4 Share</button>' +
        '<button onclick="ChoreInvoice.close()" class="secondary">\u2190 Back</button>' +
      '</div>';

    return html;
  }

  // ─────────────────────────────────────────────
  //  Core Methods
  // ─────────────────────────────────────────────

  /**
   * Show the invoice preview.
   * Renders the invoice object into #invoice-preview, then shows that screen.
   *
   * @param {Object} invoice - Invoice object from ChoreApp
   */
  function showPreview(invoice) {
    currentInvoice = invoice;

    var previewEl = document.getElementById('invoice-preview');
    if (!previewEl) {
      console.error('ChoreInvoice: #invoice-preview element not found.');
      return;
    }

    // Render the full invoice HTML into the preview container
    var container = previewEl.querySelector('.app-container');
    if (container) {
      container.innerHTML = buildInvoiceHTML(invoice);
    } else {
      previewEl.innerHTML = '<div class="app-container">' + buildInvoiceHTML(invoice) + '</div>';
    }

    // Show the invoice-preview screen, hide all others
    if (typeof ChoreUI !== 'undefined' && typeof ChoreUI.showScreen === 'function') {
      ChoreUI.showScreen('invoice-preview');
    } else {
      // Fallback: hide all .screen sections and show #invoice-preview
      var screens = document.querySelectorAll('.screen');
      for (var i = 0; i < screens.length; i++) {
        screens[i].style.display = 'none';
      }
      previewEl.style.display = '';
    }
  }

  /**
   * Print the current invoice.
   * Relies on CSS @media print rules to hide non-invoice elements.
   */
  function print() {
    window.print();
  }

  // Alias for HTML button compatibility
  function printInvoice() {
    print();
  }

  /**
   * Download the current invoice as a PDF using html2pdf.js.
   */
  function downloadPDF() {
    if (typeof html2pdf === 'undefined') {
      showToast('PDF library not loaded. Please try again.', 'error');
      return;
    }

    var element = document.getElementById('invoice-content');
    if (!element) {
      showToast('No invoice to download.', 'error');
      return;
    }

    var invoiceId = (currentInvoice && currentInvoice.id) ? currentInvoice.id : 'INVOICE';
    var filename = 'chore-invoice-' + invoiceId + '.pdf';

    showToast('Downloading PDF...');

    var opt = {
      margin:       10,
      filename:     filename,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, useCORS: true },
      jsPDF:        { unit: 'mm', format: 'letter', orientation: 'portrait' }
    };

    try {
      html2pdf().set(opt).from(element).save()
        .then(function () {
          showToast('PDF Downloaded!', 'success');
        })
        .catch(function (err) {
          console.error('ChoreInvoice: PDF download error', err);
          showToast('Failed to download PDF. Please try again.', 'error');
        });
    } catch (err) {
      console.error('ChoreInvoice: PDF generation error', err);
      showToast('Failed to generate PDF. Please try again.', 'error');
    }
  }

  /**
   * Build a plain-text representation of an invoice for sharing via text/email.
   *
   * @param {Object} invoice
   * @returns {string}
   */
  function buildTextInvoice(invoice) {
    var profile = (typeof ChoreApp !== 'undefined' && typeof ChoreApp.getProfile === 'function')
      ? ChoreApp.getProfile(invoice.kid)
      : null;

    var kidName = profile ? profile.name : (invoice.kid || 'Kid');
    var invoiceId = invoice.id || 'INV-0000';
    var invoiceDate = invoice.date ? formatDateLong(invoice.date) : '';

    var lines = [];
    lines.push('CHORE INVOICE #' + invoiceId);
    lines.push('From: ' + kidName);
    lines.push('Date: ' + invoiceDate);
    lines.push('---');

    var items = invoice.items || [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var itemDate = item.date ? formatDate(item.date) : '';
      var itemName = item.choreName || '';
      var itemAmount = formatCurrency(item.amount || item.value || 0);
      lines.push(itemDate + ' - ' + itemName + ': ' + itemAmount);
    }

    lines.push('---');
    lines.push('TOTAL: ' + formatCurrency(invoice.total || 0));

    var isPaid = invoice.status === 'paid';
    lines.push('Status: ' + (isPaid ? 'PAID' : 'AWAITING PAYMENT'));
    lines.push('');
    lines.push('Please pay promptly! \uD83D\uDE0A');

    return lines.join('\n');
  }

  /**
   * Share the current invoice.
   *
   * Strategy (progressive fallback):
   *  1. Web Share API with PDF file attachment
   *  2. Web Share API with plain text only
   *  3. mailto: link fallback
   */
  function share() {
    if (!currentInvoice) {
      showToast('No invoice to share.', 'error');
      return;
    }

    var invoiceId = (currentInvoice && currentInvoice.id) ? currentInvoice.id : 'INVOICE';
    var textBody = buildTextInvoice(currentInvoice);
    var shareTitle = 'Chore Invoice #' + invoiceId;

    // Attempt 1: Web Share API with PDF file
    if (navigator.share && typeof html2pdf !== 'undefined') {
      var element = document.getElementById('invoice-content');
      if (element) {
        showToast('Preparing to share...');
        var opt = {
          margin:       10,
          filename:     'chore-invoice-' + invoiceId + '.pdf',
          image:        { type: 'jpeg', quality: 0.98 },
          html2canvas:  { scale: 2, useCORS: true },
          jsPDF:        { unit: 'mm', format: 'letter', orientation: 'portrait' }
        };

        try {
          html2pdf().set(opt).from(element).outputPdf('blob')
            .then(function (blob) {
              var file = new File([blob], 'chore-invoice-' + invoiceId + '.pdf', {
                type: 'application/pdf'
              });

              // Check if file sharing is supported
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                return navigator.share({
                  files: [file],
                  title: shareTitle,
                  text: textBody
                }).then(function () {
                  showToast('Invoice shared!', 'success');
                });
              } else {
                // File sharing not supported, fall through to text share
                return shareTextFallback(shareTitle, textBody);
              }
            })
            .catch(function (err) {
              // User cancelled or share failed, try text fallback
              if (err.name === 'AbortError') {
                // User cancelled - do nothing
                return;
              }
              console.warn('ChoreInvoice: File share failed, trying text share', err);
              shareTextFallback(shareTitle, textBody);
            });
        } catch (err) {
          console.warn('ChoreInvoice: PDF generation for share failed', err);
          shareTextFallback(shareTitle, textBody);
        }
        return;
      }
    }

    // No navigator.share or no html2pdf -- try text share or mailto
    shareTextFallback(shareTitle, textBody);
  }

  // Alias for HTML button compatibility
  function shareInvoice() {
    share();
  }

  /**
   * Fallback sharing: first tries Web Share API with text, then mailto.
   *
   * @param {string} title
   * @param {string} text
   */
  function shareTextFallback(title, text) {
    if (navigator.share) {
      navigator.share({
        title: title,
        text: text
      }).then(function () {
        showToast('Invoice shared!', 'success');
      }).catch(function (err) {
        if (err.name === 'AbortError') return; // user cancelled
        console.warn('ChoreInvoice: Text share failed, using mailto', err);
        shareMailtoFallback(title, text);
      });
    } else {
      shareMailtoFallback(title, text);
    }
  }

  /**
   * Last-resort fallback: open a mailto: link.
   *
   * @param {string} subject
   * @param {string} body
   */
  function shareMailtoFallback(subject, body) {
    var mailto = 'mailto:?subject=' + encodeURIComponent(subject) +
                 '&body=' + encodeURIComponent(body);
    window.location.href = mailto;
    showToast('Opening email client...', 'success');
  }

  /**
   * Close the invoice preview and return to the invoice list screen.
   */
  function close() {
    if (typeof ChoreUI !== 'undefined' && typeof ChoreUI.showScreen === 'function') {
      ChoreUI.showScreen('invoice-screen');
    } else {
      // Fallback: just hide the preview
      var previewEl = document.getElementById('invoice-preview');
      if (previewEl) previewEl.style.display = 'none';
      var invoiceScreen = document.getElementById('invoice-screen');
      if (invoiceScreen) invoiceScreen.style.display = '';
    }

    // Re-render the invoice list if ChoreUI provides that capability
    if (typeof ChoreUI !== 'undefined' && typeof ChoreUI.renderInvoices === 'function') {
      ChoreUI.renderInvoices();
    } else if (typeof ChoreUI !== 'undefined' && typeof ChoreUI.showInvoices === 'function') {
      // Some implementations use showInvoices to re-render
      // Only call if we aren't going to loop (showInvoices may call showScreen internally)
    }
  }

  // Alias for HTML button compatibility
  function closePreview() {
    close();
  }

  /**
   * Mark an invoice as paid.
   *
   * @param {string} invoiceId
   */
  function markPaid(invoiceId) {
    if (typeof ChoreApp !== 'undefined' && typeof ChoreApp.markInvoicePaid === 'function') {
      ChoreApp.markInvoicePaid(invoiceId);
    } else {
      console.warn('ChoreInvoice: ChoreApp.markInvoicePaid not available.');
    }

    // Update the current invoice object so re-render reflects the change
    if (currentInvoice && currentInvoice.id === invoiceId) {
      currentInvoice.status = 'paid';
      showPreview(currentInvoice);
    }

    showToast('Invoice marked as paid!', 'success');
  }

  /**
   * Create a new invoice from the currently completed (uninvoiced) chores.
   * Called from the chore screen's "Create Invoice" button.
   */
  function createInvoice() {
    if (typeof ChoreApp === 'undefined' || typeof ChoreApp.createInvoice !== 'function') {
      showToast('Unable to create invoice right now.', 'error');
      return;
    }

    var invoice = ChoreApp.createInvoice(ChoreUI.currentKid);

    if (!invoice) {
      showToast('No completed chores to invoice!', 'error');
      return;
    }

    showToast('Invoice created!', 'success');
    showPreview(invoice);
  }

  // ─────────────────────────────────────────────
  //  Public API
  // ─────────────────────────────────────────────

  return {
    // Current invoice property (getter/setter)
    get currentInvoice() {
      return currentInvoice;
    },
    set currentInvoice(val) {
      currentInvoice = val;
    },

    // Core methods
    showPreview:      showPreview,
    print:            print,
    printInvoice:     printInvoice,
    downloadPDF:      downloadPDF,
    share:            share,
    shareInvoice:     shareInvoice,
    close:            close,
    closePreview:     closePreview,
    markPaid:         markPaid,
    createInvoice:    createInvoice,

    // Text builder
    buildTextInvoice: buildTextInvoice,

    // Date helpers
    formatDate:       formatDate,
    formatDateLong:   formatDateLong
  };
})();
