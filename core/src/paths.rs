//! 运行时数据落址：configs/（用户参数）与 data/（会话数据库）的目录解析。
//! 双落址定案（2026-09-10 用户拍板）：dev 构建（debug_assertions）编译期定位项目根——
//! CARGO_MANIFEST_DIR（core/）的父目录，源码树内直观可见且 cargo clean 不伤；
//! release/绿色版 = exe 同级目录（便携形态，整个文件夹即应用全量）。
//! 杜绝使用机器用户目录（翻计划书 §2.2/§2.3 的 ~/.capsule-pulse/ 旧址）；
//! 运行时文件不入仓库（.gitignore 覆盖 configs/config.json 与 data/）。

use std::io;
use std::path::PathBuf;

/// 运行时根目录：dev = 项目根；release/绿色版 = exe 所在目录。
fn runtime_root() -> io::Result<PathBuf> {
    #[cfg(debug_assertions)]
    {
        // env! 为编译期常量，仅存在于 dev 二进制（release 分支不含构建机路径）
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .ok_or_else(|| {
                io::Error::new(
                    io::ErrorKind::NotFound,
                    "无法从 CARGO_MANIFEST_DIR 定位项目根",
                )
            })?;
        Ok(root.to_path_buf())
    }
    #[cfg(not(debug_assertions))]
    {
        // 先绑定再取父目录：current_exe() 的临时值不能活过借用（E0716）
        let exe = std::env::current_exe()?;
        let root = exe
            .parent()
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "无法定位程序所在目录"))?;
        Ok(root.to_path_buf())
    }
}

/// 子目录文件路径：<root>/<dir>/<file>，目录不存在则自建。
fn ensure_under(dir_name: &str, file: &str) -> io::Result<PathBuf> {
    let dir = runtime_root()?.join(dir_name);
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join(file))
}

/// 用户配置文件路径：configs/config.json（目录不存在则自建）。
pub(crate) fn default_config_path() -> io::Result<PathBuf> {
    ensure_under("configs", "config.json")
}

/// 会话数据库路径：data/pulse.db（目录不存在则自建）。
pub(crate) fn default_db_path() -> io::Result<PathBuf> {
    ensure_under("data", "pulse.db")
}

/// 诊断日志路径：data/pulse.log（与库同目录，目录不存在则自建；FIX002.7）。
pub(crate) fn default_log_path() -> io::Result<PathBuf> {
    ensure_under("data", "pulse.log")
}

/// 通知署名图标路径：data/aumid-icon.png（PATCH012）——首启由 `aumid` 模块把内嵌图标解出到此，
/// 供 HKCU 的 `IconUri` 引用（`IconUri` 需要一个**文件路径**，不能引用 exe 内资源）。
/// 仅 Windows 调用（`aumid.rs` 的调用点在 `cfg(target_os = "windows")` 块内），同门编译避免 Linux dead_code。
#[cfg(target_os = "windows")]
pub(crate) fn default_aumid_icon_path() -> io::Result<PathBuf> {
    ensure_under("data", "aumid-icon.png")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 运行时根解析（双档）：debug 断言项目根（含 core/ 地标）；release 档
    /// runtime_root 走 exe 分支（target/release/deps 下无 core/），仅断解析成功且非空
    /// ——同一用例按编译档分派，修复 A002-P3-17 的 --release 必失败问题。
    #[test]
    fn runtime_root_resolves_per_build_profile() {
        let root = runtime_root().unwrap();
        if cfg!(debug_assertions) {
            assert!(
                root.join("core").is_dir(),
                "dev 运行时根应为项目根（实际 {root:?}）"
            );
        } else {
            assert!(!root.as_os_str().is_empty(), "release 根不应为空");
        }
    }

    /// 配置落 configs/config.json、数据库落 data/pulse.db、日志落 data/pulse.log
    /// ——均在运行时根下，不在用户主目录。
    #[test]
    fn default_paths_use_configs_and_data() {
        let config = default_config_path().unwrap();
        assert_eq!(config.file_name().unwrap(), "config.json");
        assert_eq!(config.parent().unwrap().file_name().unwrap(), "configs");

        let db = default_db_path().unwrap();
        assert_eq!(db.file_name().unwrap(), "pulse.db");
        assert_eq!(db.parent().unwrap().file_name().unwrap(), "data");

        let log = default_log_path().unwrap();
        assert_eq!(log.file_name().unwrap(), "pulse.log");
        assert_eq!(log.parent().unwrap().file_name().unwrap(), "data");
    }
}
