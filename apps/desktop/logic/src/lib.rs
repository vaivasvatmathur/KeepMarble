//! What the desktop app remembers and when it rings. Pure: the time is always given from outside.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use time::{format_description::well_known::Rfc3339, OffsetDateTime};

/// A reminder missed while the computer slept or was off still shows if it is no older than this.
pub const MISSED_FOR: i64 = 12 * 60 * 60;
/// How long a shown reminder is remembered, so it never rings twice. Longer than the server looks ahead.
const REMEMBER_FOR: i64 = 40 * 24 * 60 * 60;
pub const MOST_WAITING: usize = 200;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub text: String,
    pub url: Option<String>,
    pub is_private: bool,
    pub is_pinned: bool,
    pub in_topic: bool,
    pub updated_at: String,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Ring {
    /// Names the moment for the server. Kept as it came, so nothing is lost by rounding.
    pub occurrence: String,
    /// When to ring: the same, or the end of the quiet hours.
    pub show: String,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Reminder {
    pub id: String,
    pub note_id: String,
    pub title: String,
    pub fired_at: Option<String>,
    pub times: Vec<Ring>,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Topic {
    pub id: String,
    pub name: String,
}
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Copy {
    pub notes: Vec<Note>,
    pub reminders: Vec<Reminder>,
    pub topics: Vec<Topic>,
}
/// A note written here that the server has not confirmed yet.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Draft {
    pub note_id: String,
    pub edit_id: String,
    pub at: String,
    pub content: serde_json::Value,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Answer {
    pub reminder: String,
    pub occurrence: String,
    pub until: Option<String>,
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Options {
    pub size: String,
    pub theme: String,
    pub opacity: u8,
    pub locked: bool,
    pub show: String,
    pub topic: Option<String>,
    pub capture_keys: String,
    pub show_keys: String,
}
impl Default for Options {
    fn default() -> Self {
        Self {
            size: "medium".into(), theme: "system".into(), opacity: 92, locked: false, show: "pins".into(), topic: None,
            capture_keys: "Ctrl+Alt+K".into(), show_keys: "Ctrl+Alt+M".into(),
        }
    }
}
/// Everything kept on disk. The key that opens the server is not here; it is in the system's keychain.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Saved {
    pub copy: Copy,
    pub last_sync: Option<i64>,
    pub waiting: Vec<Draft>,
    pub answers: Vec<Answer>,
    /// Reminders that rang, by reminder and moment, with the time they rang.
    pub rung: BTreeMap<String, i64>,
    pub options: Options,
}
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Alert {
    pub reminder: String,
    pub note_id: String,
    pub title: String,
    pub occurrence: String,
    pub missed: bool,
}

pub fn seconds(text: &str) -> Option<i64> {
    OffsetDateTime::parse(text, &Rfc3339).ok().map(|t| t.unix_timestamp())
}
pub fn text_of(at: i64) -> String {
    OffsetDateTime::from_unix_timestamp(at).ok().and_then(|t| t.format(&Rfc3339).ok()).unwrap_or_default()
}
fn key(reminder: &str, occurrence: &str) -> Option<String> {
    seconds(occurrence).map(|at| format!("{reminder} {at}"))
}

impl Saved {
    fn rings(&self) -> impl Iterator<Item = (&Reminder, &str, i64)> {
        self.copy.reminders.iter().flat_map(|r| {
            // The server may have rung already, for the phone. This computer still shows it, once.
            let fired = r.fired_at.iter().filter_map(move |t| Some((r, t.as_str(), seconds(t)?)));
            let coming = r.times.iter().filter_map(move |t| Some((r, t.occurrence.as_str(), seconds(&t.show)?)));
            coming.chain(fired)
        })
    }

    /// What should ring now. Each moment is given once, even across restarts, if the caller saves afterwards.
    pub fn ring(&mut self, now: i64) -> Vec<Alert> {
        let mut alerts = Vec::new();
        let due: Vec<(Alert, String, i64)> = self.rings().filter(|(_, _, show)| *show <= now).filter_map(|(r, occurrence, show)| {
            let alert = Alert { reminder: r.id.clone(), note_id: r.note_id.clone(), title: r.title.clone(), occurrence: occurrence.into(), missed: now - show > 120 };
            Some((alert, key(&r.id, occurrence)?, show))
        }).collect();
        for (alert, key, show) in due {
            if self.rung.contains_key(&key) { continue; }
            self.rung.insert(key, now);
            if now - show <= MISSED_FOR { alerts.push(alert); }
        }
        self.rung.retain(|_, at| now - *at < REMEMBER_FOR);
        alerts
    }

    /// The next moment something rings, so the app need not look all the time.
    pub fn next_ring(&self, now: i64) -> Option<i64> {
        self.rings().filter(|(r, occurrence, show)| *show > now && key(&r.id, occurrence).is_some_and(|k| !self.rung.contains_key(&k))).map(|(_, _, show)| show).min()
    }

    pub fn add_draft(&mut self, draft: Draft) -> Result<(), &'static str> {
        if self.waiting.len() >= MOST_WAITING { return Err("Too many notes are waiting to be sent. Connect to the internet first."); }
        if !self.waiting.iter().any(|d| d.note_id == draft.note_id) { self.waiting.push(draft); }
        Ok(())
    }

    /// Done, or later. Shows here at once and is sent when there is a connection.
    pub fn answer(&mut self, answer: Answer) {
        let Some(at) = seconds(&answer.occurrence) else { return };
        if let Some(r) = self.copy.reminders.iter_mut().find(|r| r.id == answer.reminder) {
            r.fired_at = None;
            r.times.retain(|t| seconds(&t.occurrence).is_some_and(|t| t > at));
            if let Some(until) = &answer.until { r.times.insert(0, Ring { occurrence: until.clone(), show: until.clone() }); }
        }
        self.answers.push(answer);
    }

    /// Takes the server's copy. Answers that were not sent yet still hold, so nothing rings again by mistake.
    pub fn take(&mut self, copy: Copy, now: i64) {
        self.copy = copy;
        self.last_sync = Some(now);
        for answer in std::mem::take(&mut self.answers) { self.answer(answer); }
    }

    /// Everything of this person goes; the look of the widget stays.
    pub fn forget(&mut self) {
        *self = Saved { options: std::mem::take(&mut self.options), ..Saved::default() };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_798_880_400;
    fn ring_at(at: i64) -> Ring { Ring { occurrence: text_of(at), show: text_of(at) } }
    fn with(times: Vec<Ring>, fired: Option<i64>) -> Saved {
        let reminder = Reminder { id: "r".into(), note_id: "n".into(), title: "Dentist".into(), fired_at: fired.map(text_of), times };
        Saved { copy: Copy { reminders: vec![reminder], ..Copy::default() }, ..Saved::default() }
    }
    fn restart(s: &Saved) -> Saved { serde_json::from_str(&serde_json::to_string(s).unwrap()).unwrap() }

    #[test]
    fn rings_on_time_and_only_once_even_after_a_restart() {
        let mut s = with(vec![ring_at(NOW)], None);
        assert!(s.ring(NOW - 1).is_empty());
        let rang = s.ring(NOW);
        assert_eq!(rang.len(), 1);
        assert!(!rang[0].missed);
        assert!(s.ring(NOW + 1).is_empty());
        assert!(restart(&s).ring(NOW + 60).is_empty());
    }
    #[test]
    fn the_server_ringing_first_or_later_makes_no_second_ring() {
        let mut s = with(vec![ring_at(NOW)], None);
        assert_eq!(s.ring(NOW).len(), 1);
        // The next copy says it has fired, with another way of writing the same moment.
        let mut copy = s.copy.clone();
        copy.reminders[0].times.clear();
        copy.reminders[0].fired_at = Some(text_of(NOW).replace('Z', ".000001+00:00"));
        s.take(copy, NOW + 5);
        assert!(s.ring(NOW + 5).is_empty());
        assert_eq!(with(vec![], Some(NOW - 30)).ring(NOW).len(), 1, "a computer that had not rung yet still does");
    }
    #[test]
    fn missed_ones_show_once_for_twelve_hours_and_then_never() {
        let mut s = with(vec![ring_at(NOW - MISSED_FOR - 1), ring_at(NOW - MISSED_FOR), ring_at(NOW - 3600)], None);
        let rang = s.ring(NOW);
        assert_eq!(rang.len(), 2);
        assert!(rang.iter().all(|a| a.missed));
        assert!(s.ring(NOW + 1).is_empty());
    }
    #[test]
    fn quiet_hours_move_the_ring_but_not_the_moment() {
        let mut s = with(vec![Ring { occurrence: text_of(NOW), show: text_of(NOW + 7200) }], None);
        assert!(s.ring(NOW + 7199).is_empty());
        assert_eq!(s.next_ring(NOW), Some(NOW + 7200));
        assert_eq!(s.ring(NOW + 7200)[0].occurrence, text_of(NOW));
    }
    #[test]
    fn a_repeating_reminder_keeps_ringing_with_no_connection() {
        let day = 86_400;
        let mut s = with((0..3).map(|d| ring_at(NOW + d * day)).collect(), None);
        let total: usize = (0..3).map(|d| s.ring(NOW + d * day).len()).sum();
        assert_eq!(total, 3);
        assert_eq!(s.next_ring(NOW + 2 * day), None);
    }
    #[test]
    fn an_answer_without_a_connection_holds_when_an_older_copy_arrives() {
        let mut s = with(vec![ring_at(NOW), ring_at(NOW + 86_400)], None);
        let old = s.copy.clone();
        s.ring(NOW);
        s.answer(Answer { reminder: "r".into(), occurrence: text_of(NOW), until: Some(text_of(NOW + 600)) });
        s.take(old, NOW + 60);
        assert_eq!(s.answers.len(), 1);
        assert_eq!(s.next_ring(NOW + 60), Some(NOW + 600));
        assert!(s.ring(NOW + 599).is_empty());
        assert_eq!(s.ring(NOW + 600).len(), 1);
    }
    #[test]
    fn a_note_waits_once_and_there_is_a_limit() {
        let draft = |id: usize| Draft { note_id: id.to_string(), edit_id: "e".into(), at: text_of(NOW), content: serde_json::json!({ "title": "Milk" }) };
        let mut s = Saved::default();
        s.add_draft(draft(0)).unwrap();
        s.add_draft(draft(0)).unwrap();
        assert_eq!(restart(&s).waiting.len(), 1);
        for i in 1..MOST_WAITING { s.add_draft(draft(i)).unwrap(); }
        assert!(s.add_draft(draft(MOST_WAITING)).is_err());
    }
    #[test]
    fn disconnecting_leaves_nothing_of_the_person() {
        let mut s = with(vec![ring_at(NOW)], None);
        s.options.size = "large".into();
        s.ring(NOW);
        s.forget();
        assert_eq!(s, Saved { options: Options { size: "large".into(), ..Options::default() }, ..Saved::default() });
    }
    #[test]
    fn a_file_from_another_version_still_opens() {
        let s: Saved = serde_json::from_str(r#"{"options":{"size":"small"},"new":1}"#).unwrap();
        assert_eq!((s.options.size.as_str(), s.options.opacity), ("small", 92));
    }
    #[test]
    fn a_broken_time_is_skipped() {
        let mut s = with(vec![Ring { occurrence: "soon".into(), show: "soon".into() }], None);
        assert!(s.ring(NOW).is_empty());
    }
}
