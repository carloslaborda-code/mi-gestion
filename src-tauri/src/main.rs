// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Claude arranca la misma app con --mcp para hablar con ella sin ventana.
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        std::process::exit(mi_gestion_lib::servidor_mcp());
    }
    mi_gestion_lib::run()
}
