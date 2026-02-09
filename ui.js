/* ============================================================
   ui.js  -  DOM rendering / screen management for Chore List
   Depends on window.ChoreApp (data.js loaded first)
   ============================================================ */

window.ChoreUI = (function () {
  'use strict';

  // -------------------------------------------------------
  // Kid metadata (emoji, display name, CSS colour variable)
  // -------------------------------------------------------
  var KID_META = {
    sol: { name: 'Sol', emoji: '\uD83E\uDD81', color: 'var(--sol-color)' },   // lion
    dek: { name: 'Dek', emoji: '\uD83D\uDC09', color: 'var(--dek-color)' }    // dragon
  };

  // -------------------------------------------------------
  // Internal state
  // -------------------------------------------------------
  var _currentKid = null;
  var _toastTimer = null;

  // -------------------------------------------------------
  // Utility: sanitise a string before injecting into HTML
  // -------------------------------------------------------
  function sanitize(str) {
    if (typeof str !== 'string') return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  // -------------------------------------------------------
  // Utility: format a number as USD currency string
  // -------------------------------------------------------
  function formatMoney(n) {
    var num = parseFloat(n);
    if (isNaN(num)) num = 0;
    return '$' + num.toFixed(2);
  }

  // -------------------------------------------------------
  // Utility: format a date string / Date as "Mon D, YYYY"
  // -------------------------------------------------------
  function formatDate(d) {
    var date = (d instanceof Date) ? d : new Date(d);
    if (isNaN(date.getTime())) return String(d);
    var months = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec'];
    return months[date.getMonth()] + ' ' + date.getDate() + ', ' + date.getFullYear();
  }

  // -------------------------------------------------------
  // Utility: list of screen IDs
  // -------------------------------------------------------
  var ALL_SCREENS = [
    'profile-screen',
    'chore-screen',
    'invoice-screen',
    'invoice-preview',
    'parent-screen'
  ];

  // =======================================================
  //  SCREEN MANAGEMENT
  // =======================================================

  /**
   * Hide every screen, then show the one matching screenId.
   * Applies a short fadeIn animation class.
   */
  function showScreen(screenId) {
    ALL_SCREENS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });

    var target = document.getElementById(screenId);
    if (target) {
      target.style.display = '';
      // Trigger fadeIn animation by removing + re-adding class
      target.classList.remove('fadeIn');
      // Force reflow so the re-add actually triggers the animation
      void target.offsetWidth;
      target.classList.add('fadeIn');
    }
  }

  // =======================================================
  //  INIT
  // =======================================================

  function init() {
    // Defensive: make sure data layer is available
    if (typeof window.ChoreApp === 'undefined') {
      console.error('ChoreUI.init(): ChoreApp (data.js) is not loaded yet.');
      return;
    }

    // Initialise the data layer
    window.ChoreApp.init();

    // Start on the profile selection screen
    showScreen('profile-screen');
  }

  // =======================================================
  //  PROFILE SELECTION
  // =======================================================

  function selectProfile(kid) {
    _currentKid = kid;
    var meta = KID_META[kid] || KID_META.sol;

    // Update the header bar title
    var titleEl = document.getElementById('chore-screen-title');
    if (titleEl) {
      titleEl.textContent = meta.emoji + ' ' + meta.name + "'s Chores";
    }

    // Update header bar bottom-border colour
    var headerEl = document.querySelector('#chore-screen .screen-header');
    if (headerEl) {
      headerEl.style.borderBottom = '3px solid ' + meta.color;
    }

    // Update earnings badge colour
    var earningsBadge = document.getElementById('chore-earnings');
    if (earningsBadge) {
      earningsBadge.style.background = meta.color;
    }

    // Update checkbox accent colour
    var choreScreen = document.getElementById('chore-screen');
    if (choreScreen) {
      choreScreen.style.setProperty('--kid-color', meta.color);
    }

    // Render chore list and show the screen
    renderChores();
    showScreen('chore-screen');
  }

  // =======================================================
  //  CHORE LIST RENDERING
  // =======================================================

  function renderChores() {
    if (!_currentKid) return;

    var chores = window.ChoreApp.getChores();
    var container = document.getElementById('chore-list');
    if (!container) return;

    // Group chores by category
    var categories = {};
    var catOrder = ['easy', 'medium', 'hard'];

    chores.forEach(function (chore) {
      var cat = (chore.category || 'easy').toLowerCase();
      if (!categories[cat]) categories[cat] = [];
      categories[cat].push(chore);
    });

    var html = '';

    catOrder.forEach(function (cat) {
      var list = categories[cat];
      if (!list || list.length === 0) return;

      var catLabel = cat.charAt(0).toUpperCase() + cat.slice(1);
      html += '<h4 style="margin:0.75rem 0 0.35rem;color:#888;font-size:0.8rem;text-transform:uppercase;letter-spacing:0.5px;">' + sanitize(catLabel) + '</h4>';

      list.forEach(function (chore) {
        var doneToday = window.ChoreApp.isChoreCompletedToday(chore.id, _currentKid);
        var completedClass = doneToday ? ' completed' : '';
        var checkedAttr = doneToday ? ' checked' : '';

        html += '<article class="chore-card' + completedClass + '" data-chore-id="' + chore.id + '">'
              +   '<input type="checkbox"' + checkedAttr + ' onchange="ChoreUI.toggleChore(' + chore.id + ')">'
              +   '<span class="chore-name">' + sanitize(chore.name) + '</span>'
              +   '<span class="chore-value category-' + sanitize(cat) + '">' + formatMoney(chore.value) + '</span>'
              + '</article>';
      });
    });

    container.innerHTML = html;

    // Update weekly earnings display
    _updateEarnings();
  }

  function _updateEarnings() {
    var earningsEl = document.getElementById('chore-earnings');
    if (!earningsEl || !_currentKid) return;
    var amount = window.ChoreApp.getWeeklyEarnings(_currentKid);
    earningsEl.textContent = formatMoney(amount) + ' this week';
  }

  // =======================================================
  //  TOGGLE CHORE (complete / uncomplete)
  // =======================================================

  function toggleChore(choreId) {
    if (!_currentKid) return;

    var doneToday = window.ChoreApp.isChoreCompletedToday(choreId, _currentKid);

    if (doneToday) {
      window.ChoreApp.uncompleteChore(doneToday);
    } else {
      window.ChoreApp.completeChore(choreId, _currentKid);

      // Find the chore value for the toast message
      var chores = window.ChoreApp.getChores();
      var chore = null;
      for (var i = 0; i < chores.length; i++) {
        if (chores[i].id === choreId) { chore = chores[i]; break; }
      }
      var valueStr = chore ? formatMoney(chore.value) : '';
      showToast('Nice work! +' + valueStr, 'success');
    }

    renderChores();
  }

  // =======================================================
  //  INVOICE LIST
  // =======================================================

  function showInvoices() {
    renderInvoices();
    showScreen('invoice-screen');
  }

  function renderInvoices() {
    if (!_currentKid) return;

    var invoices = window.ChoreApp.getInvoices(_currentKid);
    var container = document.getElementById('invoice-list');
    if (!container) return;

    var html = '';

    // "Create New Invoice" button at the top
    html += '<button onclick="ChoreUI.createInvoice()" '
          + 'style="width:100%;padding:0.7rem;border-radius:10px;font-weight:700;font-size:0.95rem;'
          + 'cursor:pointer;border:2px dashed #ccc;background:#fff;color:#555;margin-bottom:0.75rem;"'
          + '>+ Create New Invoice</button>';

    if (!invoices || invoices.length === 0) {
      html += '<div class="empty-state">'
            +   '<span class="empty-emoji">&#x1F4CB;</span>'
            +   '<p>No invoices yet</p>'
            + '</div>';
    } else {
      invoices.forEach(function (inv) {
        var statusClass = (inv.status || 'unpaid').toLowerCase();
        var statusLabel = (inv.status || 'UNPAID').toUpperCase();
        html += '<article class="invoice-card" onclick="ChoreUI.viewInvoice(\'' + sanitize(inv.id) + '\')">'
              +   '<div class="invoice-info">'
              +     '<span class="invoice-number">Invoice #' + sanitize(inv.id) + '</span>'
              +     '<span class="invoice-date">' + formatDate(inv.date) + '</span>'
              +   '</div>'
              +   '<div class="invoice-meta">'
              +     '<span class="invoice-amount">' + formatMoney(inv.total) + '</span>'
              +     '<span class="status-badge ' + sanitize(statusClass) + '">' + sanitize(statusLabel) + '</span>'
              +   '</div>'
              + '</article>';
      });
    }

    container.innerHTML = html;
  }

  // =======================================================
  //  CREATE INVOICE
  // =======================================================

  function createInvoice() {
    if (!_currentKid) return;

    var invoice = window.ChoreApp.createInvoice(_currentKid);

    if (!invoice) {
      showToast('No approved chores to invoice!', 'error');
      return;
    }

    // Delegate preview to the invoice module
    if (typeof window.ChoreInvoice !== 'undefined' && typeof window.ChoreInvoice.showPreview === 'function') {
      window.ChoreInvoice.showPreview(invoice);
    } else {
      // Fallback: just switch to preview screen
      viewInvoice(invoice.id);
    }
  }

  // =======================================================
  //  VIEW SINGLE INVOICE
  // =======================================================

  function viewInvoice(invoiceId) {
    if (!_currentKid) return;

    var invoices = window.ChoreApp.getInvoices(_currentKid);
    var invoice = null;
    for (var i = 0; i < invoices.length; i++) {
      if (invoices[i].id === invoiceId) { invoice = invoices[i]; break; }
    }

    if (!invoice) return;

    // Delegate to ChoreInvoice if available
    if (typeof window.ChoreInvoice !== 'undefined' && typeof window.ChoreInvoice.showPreview === 'function') {
      window.ChoreInvoice.showPreview(invoice);
    } else {
      // Manual fallback rendering into the preview section
      _renderInvoicePreview(invoice);
      showScreen('invoice-preview');
    }
  }

  /**
   * Fallback: render invoice data into the #invoice-preview elements.
   */
  function _renderInvoicePreview(invoice) {
    var meta = KID_META[_currentKid] || KID_META.sol;

    var numEl = document.getElementById('invoice-preview-number');
    if (numEl) numEl.textContent = '#' + invoice.id;

    var fromEl = document.getElementById('invoice-preview-from');
    if (fromEl) fromEl.textContent = meta.emoji + ' ' + meta.name;

    var dateEl = document.getElementById('invoice-preview-date');
    if (dateEl) dateEl.textContent = 'Date: ' + formatDate(invoice.date);

    var idEl = document.getElementById('invoice-preview-id');
    if (idEl) idEl.textContent = '#' + invoice.id;

    // Line items
    var tbody = document.getElementById('invoice-preview-items');
    if (tbody && invoice.items) {
      var rows = '';
      invoice.items.forEach(function (item) {
        rows += '<tr>'
              +   '<td>' + formatDate(item.date) + '</td>'
              +   '<td>' + sanitize(item.choreName || '') + '</td>'
              +   '<td>' + formatMoney(item.amount || item.value || 0) + '</td>'
              + '</tr>';
      });
      tbody.innerHTML = rows;
    }

    // Total
    var totalEl = document.getElementById('invoice-preview-total');
    if (totalEl) totalEl.textContent = formatMoney(invoice.total);

    // Status badge
    var statusEl = document.getElementById('invoice-preview-status');
    if (statusEl) {
      var s = (invoice.status || 'unpaid').toLowerCase();
      statusEl.innerHTML = '<span class="status-badge ' + sanitize(s) + '">' + sanitize(s.toUpperCase()) + '</span>';
    }
  }

  // =======================================================
  //  PARENT MODE
  // =======================================================

  function showParentMode() {
    showScreen('parent-screen');

    // Reset tabs to "pending"
    _activateParentTab('pending');

    renderPendingApprovals();
    renderActivity();
    renderChoreEditor();
  }

  // ---- Tabs ----

  function switchParentTab(tabName, btnEl) {
    _activateParentTab(tabName);

    // Render content based on tab
    if (tabName === 'pending') renderPendingApprovals();
    if (tabName === 'activity') renderActivity();
    if (tabName === 'settings') renderChoreEditor();
  }

  function _activateParentTab(tabName) {
    // Update tab button active states
    var tabBtns = document.querySelectorAll('.parent-tabs button');
    var tabMap = ['pending', 'activity', 'settings'];
    tabBtns.forEach(function (btn, idx) {
      if (tabMap[idx] === tabName) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Show / hide tab content sections
    var sections = {
      pending: document.getElementById('pending-section'),
      activity: document.getElementById('activity-section'),
      settings: document.getElementById('settings-section')
    };

    Object.keys(sections).forEach(function (key) {
      var sec = sections[key];
      if (!sec) return;
      if (key === tabName) {
        sec.classList.add('active');
      } else {
        sec.classList.remove('active');
      }
    });
  }

  // ---- Pending Approvals ----

  function renderPendingApprovals() {
    var container = document.getElementById('pending-list');
    if (!container) return;

    var pending = window.ChoreApp.getPendingApproval();

    if (!pending || pending.length === 0) {
      container.innerHTML = '<div class="empty-state">'
                          +   '<span class="empty-emoji">&#x2705;</span>'
                          +   '<p>Nothing to approve!</p>'
                          + '</div>';
      return;
    }

    var html = '';
    pending.forEach(function (item) {
      var kidKey = (item.kid || '').toLowerCase();
      var meta = KID_META[kidKey] || { name: item.kid || 'Unknown', emoji: '' };

      html += '<article class="approval-card">'
            +   '<div class="approval-header">'
            +     '<span class="approval-kid">' + sanitize(meta.name) + ' ' + meta.emoji + '</span>'
            +     '<span class="approval-value">' + formatMoney(item.choreValue || 0) + '</span>'
            +   '</div>'
            +   '<div class="approval-chore">' + sanitize(item.choreName || item.name || '') + '</div>'
            +   '<div class="approval-date">' + formatDate(item.date) + '</div>'
            +   '<div class="approval-actions">'
            +     '<button class="approve-btn" onclick="ChoreUI.approveChore(\'' + sanitize(item.id) + '\')">&#x2713; Approve</button>'
            +     '<button class="reject-btn" onclick="ChoreUI.rejectChore(\'' + sanitize(item.id) + '\')">&#x2717; Reject</button>'
            +   '</div>'
            + '</article>';
    });

    container.innerHTML = html;
  }

  function approveChore(completionId) {
    window.ChoreApp.approveChore(completionId);
    renderPendingApprovals();
    showToast('Approved!', 'success');
  }

  function rejectChore(completionId) {
    window.ChoreApp.rejectChore(completionId);
    renderPendingApprovals();
    showToast('Rejected', 'error');
  }

  // ---- Activity ----

  function renderActivity() {
    var container = document.getElementById('activity-list');
    if (!container) return;

    // Get all approved completions from both kids
    var allActivity = [];
    ['sol', 'dek'].forEach(function (kid) {
      var completions = window.ChoreApp.getApprovedCompletions(kid) || [];
      completions.forEach(function (c) {
        allActivity.push({
          kid: kid,
          choreName: c.choreName || '',
          value: c.value || 0,
          date: c.date
        });
      });
    });

    // Sort by date, most recent first
    allActivity.sort(function (a, b) {
      return new Date(b.date) - new Date(a.date);
    });

    if (allActivity.length === 0) {
      container.innerHTML = '<div class="empty-state">'
                          +   '<span class="empty-emoji">&#x1F4CA;</span>'
                          +   '<p>No activity yet</p>'
                          + '</div>';
      return;
    }

    var html = '';
    allActivity.forEach(function (item) {
      var meta = KID_META[item.kid] || { name: item.kid, emoji: '' };

      html += '<div class="activity-item">'
            +   '<div class="activity-info">'
            +     '<span class="activity-chore">' + sanitize(item.choreName) + '</span>'
            +     '<span class="activity-kid">' + sanitize(meta.name) + ' ' + meta.emoji + '</span>'
            +   '</div>'
            +   '<div class="activity-meta">'
            +     '<span class="activity-amount">' + formatMoney(item.value) + '</span>'
            +     '<span class="activity-date">' + formatDate(item.date) + '</span>'
            +   '</div>'
            + '</div>';
    });

    container.innerHTML = html;
  }

  // ---- Chore Editor (Settings) ----

  function renderChoreEditor() {
    var container = document.getElementById('chore-settings-list');
    if (!container) return;

    var chores = window.ChoreApp.getChores();

    if (!chores || chores.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No chores configured</p></div>';
      return;
    }

    var html = '';
    chores.forEach(function (chore) {
      html += '<div class="chore-setting-item">'
            +   '<span class="chore-setting-name">' + sanitize(chore.name) + '</span>'
            +   '<span class="chore-setting-value">' + formatMoney(chore.value) + '</span>'
            +   '<button class="delete-chore-btn" onclick="ChoreUI.deleteChore(' + chore.id + ')" '
            +     'aria-label="Delete ' + sanitize(chore.name) + '">&#x2716;</button>'
            + '</div>';
    });

    container.innerHTML = html;
  }

  function addChore() {
    var nameInput = document.getElementById('new-chore-name');
    var valueInput = document.getElementById('new-chore-value');

    if (!nameInput || !valueInput) return;

    var name = nameInput.value.trim();
    var value = parseFloat(valueInput.value);

    if (!name) {
      showToast('Please enter a chore name', 'error');
      return;
    }

    if (isNaN(value) || value <= 0) {
      showToast('Please enter a valid dollar amount', 'error');
      return;
    }

    window.ChoreApp.addChore(name, value, 'medium');

    // Clear the form
    nameInput.value = '';
    valueInput.value = '';

    renderChoreEditor();
    showToast('Chore added!', 'success');
  }

  function deleteChore(choreId) {
    window.ChoreApp.removeChore(choreId);
    renderChoreEditor();
    showToast('Chore removed', 'success');
  }

  // =======================================================
  //  TOAST NOTIFICATIONS
  // =======================================================

  function showToast(message, type) {
    var toast = document.getElementById('toast');
    if (!toast) return;

    // Clear any existing timer
    if (_toastTimer) {
      clearTimeout(_toastTimer);
      _toastTimer = null;
    }

    // Remove previous type classes
    toast.classList.remove('show', 'success', 'error');

    // Set message and type
    toast.textContent = message;
    if (type === 'success') toast.classList.add('success');
    if (type === 'error') toast.classList.add('error');

    // Force reflow before adding 'show' so the transition fires
    void toast.offsetWidth;
    toast.classList.add('show');

    // Auto-hide after 2.5 seconds
    _toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 2500);
  }

  // =======================================================
  //  NAVIGATION HELPERS
  // =======================================================

  function goBack() {
    // Determine which screen is currently visible and navigate accordingly
    var choreScreen = document.getElementById('chore-screen');
    var invoiceScreen = document.getElementById('invoice-screen');
    var parentScreen = document.getElementById('parent-screen');
    var invoicePreview = document.getElementById('invoice-preview');

    if (invoicePreview && invoicePreview.style.display !== 'none') {
      showScreen('invoice-screen');
    } else if (invoiceScreen && invoiceScreen.style.display !== 'none') {
      showScreen('chore-screen');
    } else if (choreScreen && choreScreen.style.display !== 'none') {
      _currentKid = null;
      showScreen('profile-screen');
    } else if (parentScreen && parentScreen.style.display !== 'none') {
      showScreen('profile-screen');
    } else {
      showScreen('profile-screen');
    }
  }

  function goHome() {
    _currentKid = null;
    showScreen('profile-screen');
  }

  // =======================================================
  //  PUBLIC API
  // =======================================================

  return {
    // state
    get currentKid() { return _currentKid; },
    set currentKid(val) { _currentKid = val; },

    // lifecycle
    init: init,

    // screen management
    showScreen: showScreen,

    // profile
    selectProfile: selectProfile,

    // chores
    renderChores: renderChores,
    toggleChore: toggleChore,

    // invoices
    showInvoices: showInvoices,
    renderInvoices: renderInvoices,
    createInvoice: createInvoice,
    viewInvoice: viewInvoice,

    // parent mode
    showParentMode: showParentMode,
    switchParentTab: switchParentTab,
    renderPendingApprovals: renderPendingApprovals,
    approveChore: approveChore,
    rejectChore: rejectChore,

    // chore editor (settings)
    renderChoreEditor: renderChoreEditor,
    addChore: addChore,
    deleteChore: deleteChore,

    // toast
    showToast: showToast,

    // navigation
    goBack: goBack,
    goHome: goHome
  };
})();
