//! Native build driver and offline HTML packer. All paths are relative to
//! the crate root and the default Cargo target directory.
use std::{env, fs, io, process::Command};

const MODULE: &str = "target/wasm32-unknown-unknown/release/rebound.wasm";
const PAGE: &str = "../docs/rust/index.html";
const PUBLISHED: &str = "../bin/rebound-rust.wasm";

fn run(program: &str, args: &[&str]) -> io::Result<()> {
    let status = Command::new(program).args(args).status()?;
    if !status.success() {
        return Err(io::Error::other(format!(
            "{program} {args:?} failed ({status})"
        )));
    }
    Ok(())
}

fn base64(bytes: &[u8]) -> String {
    let alphabet = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        for i in 0..4 {
            out.push(if i > chunk.len() {
                '='
            } else {
                alphabet[((n >> (18 - 6 * i)) & 63) as usize] as char
            });
        }
    }
    out
}

fn quote(s: &str) -> String {
    let mut out = String::from("\"");
    for ch in s.chars() {
        match ch {
            '"' | '\\' => {
                out.push('\\');
                out.push(ch);
            }
            '<' | '\0'..='\u{1f}' => out.push_str(&format!("\\u{:04x}", ch as u32)),
            _ => out.push(ch),
        }
    }
    out.push('"');
    out
}

fn insert(dst: &mut String, marker: &str, value: &str) -> io::Result<()> {
    if dst.matches(marker).count() != 1 {
        return Err(io::Error::other(format!("Expected one {marker}")));
    }
    *dst = dst.replacen(marker, value, 1);
    Ok(())
}

fn pack(path: &str) -> io::Result<()> {
    let module = fs::read(path)?;
    if module.len() <= 8 || !module.starts_with(b"\0asm\x01\0\0\0") {
        return Err(io::Error::other("Invalid WebAssembly module"));
    }
    let source = fs::read_to_string("src/panel.rs")?;
    let snippet: Vec<_> = source
        .lines()
        .map(str::trim)
        .filter(|s| {
            s.starts_with("let period = n.clamp") || s.starts_with("let offset = self.offset %")
        })
        .collect();
    if snippet.len() != 2 {
        return Err(io::Error::other("The phase example moved"));
    }
    let mut panel = fs::read_to_string("../panel/panel.js")?;
    insert(&mut panel, "@@WASM@@", &base64(&module))?;
    insert(
        &mut panel,
        "@@WORKLET@@",
        &quote(&fs::read_to_string("../panel/worklet.js")?),
    )?;
    insert(&mut panel, "@@SNIPPET@@", &quote(&snippet.join("\n")))?;
    let script = [
        fs::read_to_string("../panel/sound.js")?,
        panel,
        fs::read_to_string("../panel/glass.js")?,
    ]
    .join("\n");
    let mut page = fs::read_to_string("../panel/index.html")?
        .replace("@@LANG@@", "Rust")
        .replace("@@VERSION@@", "1.91.1");
    insert(&mut page, "@@ICON@@", "i-gear")?;
    insert(&mut page, "@@CHECK@@", "A Rust test")?;
    insert(&mut page, "@@OTHER@@", "Blood")?;
    insert(&mut page, "@@PATH@@", "")?;
    insert(
        &mut page,
        "/*STYLE*/",
        &fs::read_to_string("../panel/panel.css")?,
    )?;
    insert(&mut page, "/*PANEL*/", &script)?;
    insert(
        &mut page,
        "<!--LICENSE-->",
        &format!(
            "<!-- Numerical routines adapted from Anomaly's Blood math library.\n{}\nRust standard library\n{}\n-->",
            fs::read_to_string("NOTICE.txt")?,
            fs::read_to_string("RUST-MIT.txt")?
        ),
    )?;
    if page.contains("@@") {
        return Err(io::Error::other("Unresolved template marker"));
    }
    fs::create_dir_all("../docs/rust")?;
    if path == MODULE {
        fs::write(PUBLISHED, &module)?;
    }
    fs::write(PAGE, &page)?;
    println!(
        "Built {} byte module and {} byte offline page at {PAGE}",
        module.len(),
        page.len()
    );
    Ok(())
}

fn browser() -> io::Result<()> {
    let dir = format!("target/downloads-{}", std::process::id());
    fs::create_dir(&dir)?;
    let target = env::args().nth(2).unwrap_or_else(|| PAGE.into());
    run("node", &["../tests/browser/qa.cjs", &target, &dir])?;
    let mut total = 0;
    for bank in 1..=5 {
        let web = fs::read(format!("{dir}/browser{bank}.wav"))?;
        let native = rebound::render(&rebound::Patch::preset(bank - 1), rebound::Mode::Loop);
        if native != web {
            return Err(io::Error::other(format!("Patch {bank} differs. See {dir}")));
        }
        total += (native.len() - 44) / 4;
    }
    println!("Five browser downloads matched {total} native stereo frames");
    fs::remove_dir_all(dir)
}

fn main() -> io::Result<()> {
    env::set_current_dir(env!("CARGO_MANIFEST_DIR"))?;
    match env::args().nth(1).as_deref() {
        Some("pack") => pack(PUBLISHED),
        Some("browser") => browser(),
        None => {
            let cargo = env::var("CARGO").unwrap_or_else(|_| "cargo".into());
            run(&cargo, &["test", "--locked"])?;
            run(
                &cargo,
                &["build", "--locked", "--bin", "rebound", "--release"],
            )?;
            run(
                &cargo,
                &[
                    "build",
                    "--locked",
                    "--lib",
                    "--release",
                    "--target",
                    "wasm32-unknown-unknown",
                ],
            )?;
            pack(MODULE)
        }
        _ => Err(io::Error::other(
            "Usage: cargo run --release --bin studio [-- pack|browser [URL]]",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn padding() {
        for (input, expected) in [
            ("", ""),
            ("f", "Zg=="),
            ("fo", "Zm8="),
            ("foo", "Zm9v"),
            ("foobar", "Zm9vYmFy"),
        ] {
            assert_eq!(base64(input.as_bytes()), expected);
        }
    }
    #[test]
    fn escape() {
        assert_eq!(quote("</script>\n\""), "\"\\u003c/script>\\u000a\\\"\"");
    }
    #[test]
    fn markers() {
        let mut s = String::from("a##b");
        assert!(insert(&mut s, "#", "x").is_err());
        assert!(insert(&mut s, "-", "x").is_err());
        insert(&mut s, "##", "x").unwrap();
        assert_eq!(s, "axb");
    }
}
