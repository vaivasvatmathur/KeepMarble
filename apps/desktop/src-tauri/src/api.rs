//! The only place that talks to the server. It can call five functions and sends the key only there.
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;

pub const SITE: &str = match option_env!("KEEPMARBLE_SITE") { Some(v) => v, None => "http://localhost:3000" };
pub const API: &str = match option_env!("KEEPMARBLE_API") { Some(v) => v, None => "http://127.0.0.1:54321" };
/// The public key that every visitor of the website has too. It opens nothing by itself.
const API_KEY: &str = match option_env!("KEEPMARBLE_API_KEY") { Some(v) => v, None => "" };

#[derive(Debug)]
pub enum Problem {
    /// No connection, or the server is busy. Try again later.
    Later,
    /// The person removed this computer, or the key is wrong.
    Disconnected,
    /// The server understood and said no. The words can be shown.
    Refused(String),
}
#[derive(Deserialize, Default)]
struct Refusal { #[serde(default)] code: String, #[serde(default)] message: String }

fn call(name: &str, body: Value) -> Result<Value, Problem> {
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(20))).http_status_as_error(false).build().into();
    let mut reply = agent.post(format!("{API}/rest/v1/rpc/{name}")).header("apikey", API_KEY).send_json(body).map_err(|_| Problem::Later)?;
    if reply.status().is_success() { return reply.body_mut().read_json::<Value>().or(Ok(Value::Null)); }
    let busy = reply.status().is_server_error() || reply.status() == 429;
    let said: Refusal = reply.body_mut().read_json().unwrap_or_default();
    Err(match said.code.as_str() {
        "42501" if said.message.contains("not connected") => Problem::Disconnected,
        "KM001" | "KM002" | "22023" => Problem::Refused(said.message),
        _ if busy => Problem::Later,
        _ => { eprintln!("{name} failed: {} {}", reply.status(), said.code); Problem::Later }
    })
}

pub fn claim(code: &str, token_hash: &str, name: &str) -> Result<bool, Problem> {
    Ok(call("claim_pairing", json!({ "p_code": code, "p_token_hash": token_hash, "p_name": name }))?.as_bool().unwrap_or(false))
}
pub fn sync(token: &str, topic: Option<&str>) -> Result<Value, Problem> { call("desktop_sync", json!({ "p_token": token, "p_topic": topic })) }
pub fn capture(token: &str, d: &keepmarble_logic::Draft) -> Result<Value, Problem> {
    call("desktop_capture", json!({ "p_token": token, "p_note_id": d.note_id, "p_edit_id": d.edit_id, "p_at": d.at, "p_content": d.content }))
}
pub fn answer(token: &str, a: &keepmarble_logic::Answer) -> Result<Value, Problem> {
    call("desktop_answer", json!({ "p_token": token, "p_reminder": a.reminder, "p_occurrence": a.occurrence, "p_until": a.until }))
}
