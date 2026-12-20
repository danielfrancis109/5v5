// ===== Ascent Arena — fair play: the rules for surrender votes, reports and honor (no DOM) =====
// Shared by the browser (window.FAIRPLAY) and the server (require('../js/fairplay.js')), so both count
// votes the same way. The screens are in js/fairplayui.js; the server side is server/fairplay.js.
//
// Surrender, as in League of Legends:
//   - A team can start a vote from 15:00 on the match clock (5:00 when you are the only player in the match).
//   - Before 20:00 every player on the team has to say yes. From 20:00, 70% is enough (4 of 5, 3 of 4).
//   - Only players who are connected vote. Heroes played by the AI (bots, and players who dropped out) don't.
//   - A vote lasts 60 seconds. Not voting counts as no. After a failed vote the team waits 3 minutes.
(function (root) {
  'use strict';
  const FP = {
    SURRENDER_AT: 15 * 60,   // match seconds before a team may vote
    SOLO_AT: 5 * 60,         // ... when only one player is in the match (the rest are AI)
    MAJORITY_AT: 20 * 60,    // from here a vote needs SHARE of the team, not everyone
    SHARE: 0.7,
    WINDOW: 60,              // seconds a vote stays open
    COOLDOWN: 180,           // seconds after a failed vote before the team can vote again
    NOTE_MAX: 300,           // characters in a report's note
    REPORTS_PER_DAY: 20,     // reports one account can send in a day
    REASONS: [
      ['afk', 'Left the match or stood still'],
      ['feeding', 'Died on purpose'],
      ['griefing', 'Ruined the match for the team on purpose'],
      ['name', 'Offensive name'],
      ['cheating', 'Cheating or hacking'],
      ['other', 'Something else'],
    ],
    HONOR: [
      ['team', 'Great teamwork'],
      ['calls', 'Good calls'],
      ['gg', 'Good sport'],
    ],

    // the match second a team may start voting
    openAt(solo) { return solo ? FP.SOLO_AT : FP.SURRENDER_AT },
    // yes votes needed from this many voters at this match time
    need(voters, T) {
      if (voters <= 0) return 0;
      return T < FP.MAJORITY_AT ? voters : Math.min(voters, Math.ceil(voters * FP.SHARE - 1e-9));
    },
    clock(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') },

    // A team's vote state is {vote: null | {...}, cool: time}. "now" is any clock in seconds that keeps
    // running while the match runs (the server counts match steps); T is the match clock.
    team() { return { vote: null, cool: 0 } },
    // why this team can't start a vote now, or null
    cantStart(st, T, now, solo) {
      if (T < FP.openAt(solo)) return 'You can surrender from ' + FP.clock(FP.openAt(solo)) + ' on the match clock.';
      if (st.vote) return 'A surrender vote is already open.';
      if (now < st.cool) return 'Your team can vote to surrender again in ' + Math.ceil(st.cool - now) + ' seconds.';
      return null;
    },
    // open a vote; the player who starts it votes yes. voters: ids of the team's connected players.
    start(st, by, voters, T, now) {
      st.vote = { by, voters: voters.slice(), yes: [by], no: [], need: FP.need(voters.length, T), T, ends: now + FP.WINDOW };
      return FP.settle(st, now);
    },
    // a vote from one player; returns the vote's state, or null if it did not count
    cast(st, id, yes, now) {
      const v = st.vote;
      if (!v || !v.voters.includes(id) || v.yes.includes(id) || v.no.includes(id)) return null;
      (yes ? v.yes : v.no).push(id);
      return FP.settle(st, now);
    },
    // the players who can still vote (a voter who drops out is no longer counted); r.changed when someone left
    keep(st, ids, now) {
      const v = st.vote; if (!v) return null;
      const before = v.voters.length;
      v.voters = v.voters.filter(id => ids.includes(id));
      const changed = v.voters.length !== before;
      if (changed) {
        v.yes = v.yes.filter(id => v.voters.includes(id)); v.no = v.no.filter(id => v.voters.includes(id));
        v.need = FP.need(v.voters.length, v.T);
      }
      const r = FP.settle(st, now); r.changed = changed; return r;
    },
    // 'pass', 'fail' or 'open'. A vote that ends clears st.vote; a failed one starts the cooldown.
    settle(st, now) {
      const v = st.vote; if (!v) return null;
      let r = 'open';
      if (!v.voters.length) r = 'fail';
      else if (v.yes.length >= v.need) r = 'pass';
      else if (v.voters.length - v.no.length < v.need || now >= v.ends) r = 'fail';
      if (r !== 'open') { st.vote = null; if (r === 'fail') st.cool = now + FP.COOLDOWN }
      return { state: r, vote: v };
    },

    // a report's reasons, checked: an array of known keys, at least one
    reasons(list) {
      if (!Array.isArray(list)) return null;
      const ok = new Set(FP.REASONS.map(r => r[0]));
      const out = [...new Set(list.filter(k => typeof k === 'string' && ok.has(k)))];
      return out.length && out.length === new Set(list).size ? out : null;
    },
    note(s) { return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, FP.NOTE_MAX) : '' },
    honorKind(k) { return FP.HONOR.some(h => h[0] === k) ? k : null },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = FP;
  else root.FAIRPLAY = FP;
})(typeof window !== 'undefined' ? window : this);
