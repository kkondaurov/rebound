use rebound::{Mode, Patch, save};
use std::{env, path::Path, process::ExitCode};

fn main() -> ExitCode {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let bank = args.first().and_then(|v| v.to_str()).unwrap_or_default();
    let demo = bank == "demo";
    let n = if demo { 1 } else { bank.parse().unwrap_or(0) };
    if !(1..=5).contains(&n)
        || args.len() < 2
        || args.len() > 3
        || (args.len() == 3 && args[2] != "loop")
    {
        eprintln!("Usage: rebound 1..5|demo OUTPUT.wav [loop]");
        return ExitCode::from(2);
    }
    let mode = if demo {
        Mode::Demo
    } else if args.len() == 3 {
        Mode::Loop
    } else {
        Mode::Ring
    };
    let path = Path::new(&args[1]);
    match save(&Patch::preset(n - 1), mode, path) {
        Ok(()) => {
            println!("Wrote {} at 48000 Hz, stereo, 16-bit.", path.display());
            ExitCode::SUCCESS
        }
        Err(err) => {
            eprintln!("{}: {err}", path.display());
            if err.kind() == std::io::ErrorKind::AlreadyExists {
                ExitCode::from(2)
            } else {
                ExitCode::FAILURE
            }
        }
    }
}
