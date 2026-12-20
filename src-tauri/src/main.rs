#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[tauri::command]
async fn save_file(name: String, bytes: Vec<u8>) -> Result<(), String> {
    if name.len() > 180 || name.contains(['/', '\\', ':']) || name.contains("..") {
        return Err("Invalid file name".to_owned());
    }
    let dest = rfd::AsyncFileDialog::new()
        .set_file_name(&name)
        .save_file().await.ok_or_else(|| "Save cancelled".to_string())?;
    dest.write(&bytes).await.map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_file])
        .run(tauri::generate_context!())
        .expect("Could not launch AttendForge");
}
