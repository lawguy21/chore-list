// data.js - Chore Tracking App Data Layer
// Manages chore definitions, completions, invoices, and localStorage persistence.
// Exposes everything under window.ChoreApp

(function () {
  "use strict";

  var STORAGE_KEY = "choreApp";

  var DEFAULT_CHORES = [
    { id: 1, name: "Make your bed", value: 1.0, category: "easy" },
    { id: 2, name: "Put away toys / clean room", value: 1.5, category: "easy" },
    { id: 3, name: "Set or clear the table", value: 1.0, category: "easy" },
    { id: 4, name: "Load / unload dishwasher", value: 2.0, category: "easy" },
    { id: 5, name: "Feed pets", value: 1.5, category: "easy" },
    { id: 6, name: "Take out trash / recycling", value: 2.0, category: "medium" },
    { id: 7, name: "Vacuum a room", value: 3.0, category: "medium" },
    { id: 8, name: "Sweep / mop floors", value: 3.0, category: "medium" },
    { id: 9, name: "Fold and put away laundry", value: 3.0, category: "medium" },
    { id: 10, name: "Clean bathroom sink & counter", value: 4.0, category: "medium" },
    { id: 11, name: "Pull weeds / yard work", value: 5.0, category: "hard" },
    { id: 12, name: "Wash the car", value: 7.0, category: "hard" },
    { id: 13, name: "Mow the lawn", value: 8.0, category: "hard" }
  ];

  var PROFILES = {
    sol: { name: "Sol", emoji: "\uD83E\uDD81", color: "#4CAF50" },
    dek: { name: "Dek", emoji: "\uD83D\uDC09", color: "#2196F3" }
  };

  // ---------------------------------------------------------------------------
  // Closure-scoped data store
  // ---------------------------------------------------------------------------
  var data = null;

  function getDefaults() {
    return {
      chores: DEFAULT_CHORES.map(function (c) {
        return { id: c.id, name: c.name, value: c.value, category: c.category };
      }),
      completed: [],
      invoices: []
    };
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  window.ChoreApp = {

    // ---- Initialization -----------------------------------------------------

    init: function () {
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          // Basic shape validation
          if (
            parsed &&
            Array.isArray(parsed.chores) &&
            Array.isArray(parsed.completed) &&
            Array.isArray(parsed.invoices)
          ) {
            data = parsed;
          } else {
            data = getDefaults();
          }
        } else {
          data = getDefaults();
        }
      } catch (e) {
        // Corrupted JSON or missing localStorage - fall back to defaults
        data = getDefaults();
      }
      this.save();
    },

    save: function () {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        // localStorage may be full or unavailable; silently fail
      }
    },

    reset: function () {
      data = getDefaults();
      this.save();
    },

    // ---- Profile Data -------------------------------------------------------

    getProfile: function (kid) {
      return PROFILES[kid] || null;
    },

    getProfiles: function () {
      return PROFILES;
    },

    // ---- Chore Management ---------------------------------------------------

    getChores: function () {
      return data.chores;
    },

    addChore: function (name, value, category) {
      var maxId = 0;
      for (var i = 0; i < data.chores.length; i++) {
        if (data.chores[i].id > maxId) {
          maxId = data.chores[i].id;
        }
      }
      var newChore = {
        id: maxId + 1,
        name: name,
        value: value,
        category: category
      };
      data.chores.push(newChore);
      this.save();
      return newChore;
    },

    removeChore: function (choreId) {
      data.chores = data.chores.filter(function (c) {
        return c.id !== choreId;
      });
      this.save();
    },

    getChoreById: function (choreId) {
      for (var i = 0; i < data.chores.length; i++) {
        if (data.chores[i].id === choreId) {
          return data.chores[i];
        }
      }
      return null;
    },

    // ---- Completing Chores --------------------------------------------------

    completeChore: function (choreId, kid) {
      var entry = {
        id: "c_" + Date.now(),
        choreId: choreId,
        kid: kid,
        date: this.getToday(),
        approved: false,
        paid: false
      };
      data.completed.push(entry);
      this.save();
      return entry;
    },

    uncompleteChore: function (completionId) {
      data.completed = data.completed.filter(function (c) {
        // Only remove if not yet approved
        if (c.id === completionId && c.approved === false) {
          return false;
        }
        return true;
      });
      this.save();
    },

    getCompletedToday: function (kid) {
      var today = this.getToday();
      var ids = [];
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid && c.date === today) {
          ids.push(c.id);
        }
      }
      return ids;
    },

    isChoreCompletedToday: function (choreId, kid) {
      var today = this.getToday();
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.choreId === choreId && c.kid === kid && c.date === today) {
          return c.id;
        }
      }
      return null;
    },

    // ---- Parent Approval ----------------------------------------------------

    approveChore: function (completionId) {
      for (var i = 0; i < data.completed.length; i++) {
        if (data.completed[i].id === completionId) {
          data.completed[i].approved = true;
          break;
        }
      }
      this.save();
    },

    rejectChore: function (completionId) {
      data.completed = data.completed.filter(function (c) {
        return c.id !== completionId;
      });
      this.save();
    },

    getPendingApproval: function () {
      var self = this;
      var pending = [];
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.approved === false) {
          var chore = self.getChoreById(c.choreId);
          var profile = self.getProfile(c.kid);
          pending.push({
            id: c.id,
            choreId: c.choreId,
            kid: c.kid,
            date: c.date,
            approved: c.approved,
            paid: c.paid,
            choreName: chore ? chore.name : "Unknown chore",
            choreValue: chore ? chore.value : 0,
            kidName: profile ? profile.name : c.kid,
            kidEmoji: profile ? profile.emoji : "",
            kidColor: profile ? profile.color : "#999999"
          });
        }
      }
      return pending;
    },

    getApprovedCompletions: function (kid) {
      var self = this;
      var result = [];
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid && c.approved === true) {
          var chore = self.getChoreById(c.choreId);
          result.push({
            id: c.id,
            kid: c.kid,
            choreName: chore ? chore.name : "Unknown chore",
            value: chore ? chore.value : 0,
            date: c.date,
            paid: c.paid
          });
        }
      }
      return result;
    },

    // ---- Invoice Management -------------------------------------------------

    createInvoice: function (kid) {
      var self = this;

      // Gather approved + unpaid completions for this kid
      var eligible = [];
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid && c.approved === true && c.paid === false) {
          eligible.push(c);
        }
      }

      if (eligible.length === 0) {
        return null;
      }

      // Determine next invoice number for this kid
      var prefix = kid.toUpperCase() + "-";
      var maxNum = 0;
      for (var j = 0; j < data.invoices.length; j++) {
        var inv = data.invoices[j];
        if (inv.id.indexOf(prefix) === 0) {
          var numPart = parseInt(inv.id.substring(prefix.length), 10);
          if (!isNaN(numPart) && numPart > maxNum) {
            maxNum = numPart;
          }
        }
      }
      var nextNum = maxNum + 1;
      var invoiceId = prefix + ("0000" + nextNum).slice(-4);

      // Build line items and total
      var items = [];
      var total = 0;
      for (var k = 0; k < eligible.length; k++) {
        var entry = eligible[k];
        var chore = self.getChoreById(entry.choreId);
        var amount = chore ? chore.value : 0;
        items.push({
          choreId: entry.choreId,
          choreName: chore ? chore.name : "Unknown chore",
          date: entry.date,
          amount: amount
        });
        total += amount;
      }

      // Round total to avoid floating point issues
      total = Math.round(total * 100) / 100;

      var invoice = {
        id: invoiceId,
        kid: kid,
        date: self.getToday(),
        items: items,
        total: total,
        status: "unpaid"
      };

      data.invoices.push(invoice);

      // Mark completions as paid
      for (var m = 0; m < eligible.length; m++) {
        eligible[m].paid = true;
      }

      self.save();
      return invoice;
    },

    getInvoices: function (kid) {
      var result = [];
      for (var i = 0; i < data.invoices.length; i++) {
        if (data.invoices[i].kid === kid) {
          result.push(data.invoices[i]);
        }
      }
      // Sort newest first (by date descending, then by id descending for same date)
      result.sort(function (a, b) {
        if (a.date > b.date) return -1;
        if (a.date < b.date) return 1;
        // Same date - compare by ID to keep newest first
        if (a.id > b.id) return -1;
        if (a.id < b.id) return 1;
        return 0;
      });
      return result;
    },

    getAllInvoices: function () {
      var result = data.invoices.slice();
      result.sort(function (a, b) {
        if (a.date > b.date) return -1;
        if (a.date < b.date) return 1;
        if (a.id > b.id) return -1;
        if (a.id < b.id) return 1;
        return 0;
      });
      return result;
    },

    markInvoicePaid: function (invoiceId) {
      for (var i = 0; i < data.invoices.length; i++) {
        if (data.invoices[i].id === invoiceId) {
          data.invoices[i].status = "paid";
          break;
        }
      }
      this.save();
    },

    getInvoiceById: function (invoiceId) {
      for (var i = 0; i < data.invoices.length; i++) {
        if (data.invoices[i].id === invoiceId) {
          return data.invoices[i];
        }
      }
      return null;
    },

    // ---- Statistics ---------------------------------------------------------

    getWeeklyEarnings: function (kid) {
      // Current week Monday through Sunday
      var now = new Date();
      var day = now.getDay(); // 0=Sun, 1=Mon, ...
      // Calculate offset to Monday: if Sunday (0) treat as 7 so offset = 6
      var offsetToMonday = (day === 0) ? 6 : day - 1;

      var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetToMonday);
      var sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

      var mondayStr = this._dateToISO(monday);
      var sundayStr = this._dateToISO(sunday);

      var total = 0;
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid && c.approved === true && c.date >= mondayStr && c.date <= sundayStr) {
          var chore = this.getChoreById(c.choreId);
          if (chore) {
            total += chore.value;
          }
        }
      }
      return Math.round(total * 100) / 100;
    },

    getTotalUnpaid: function (kid) {
      var total = 0;
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid && c.approved === true && c.paid === false) {
          var chore = this.getChoreById(c.choreId);
          if (chore) {
            total += chore.value;
          }
        }
      }
      return Math.round(total * 100) / 100;
    },

    getStreak: function (kid) {
      // Build a Set of distinct dates this kid has completed at least one chore
      var dateSet = {};
      for (var i = 0; i < data.completed.length; i++) {
        var c = data.completed[i];
        if (c.kid === kid) {
          dateSet[c.date] = true;
        }
      }

      // Walk backwards from today counting consecutive days
      var streak = 0;
      var current = new Date();

      while (true) {
        var dateStr = this._dateToISO(current);
        if (dateSet[dateStr]) {
          streak++;
          current.setDate(current.getDate() - 1);
        } else {
          break;
        }
      }

      return streak;
    },

    // ---- Utility ------------------------------------------------------------

    getToday: function () {
      return this._dateToISO(new Date());
    },

    formatCurrency: function (amount) {
      return "$" + amount.toFixed(2);
    },

    generateId: function () {
      return "c_" + Date.now();
    },

    // ---- Internal helpers (prefixed with _) ---------------------------------

    _dateToISO: function (dateObj) {
      var y = dateObj.getFullYear();
      var m = dateObj.getMonth() + 1;
      var d = dateObj.getDate();
      return y + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
    }
  };
})();
