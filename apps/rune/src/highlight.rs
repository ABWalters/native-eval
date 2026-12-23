//! A small syntax colouriser for one line of TypeScript. Colours come from SPEC §2:
//! keyword accent, string green, number muted, comment grey, the rest plain.

use rune::{Color, Span};

pub struct Palette {
    pub keyword: Color,
    pub string: Color,
    pub number: Color,
    pub comment: Color,
}

const KEYWORDS: [&str; 19] = [
    "import", "export", "from", "as", "function", "const", "let", "var", "return", "for", "if",
    "else", "throw", "new", "await", "async", "while", "of", "in",
];

/// Coloured byte ranges of `code`. Plain text gets no span.
pub fn spans(code: &str, pal: &Palette) -> Vec<Span> {
    let bytes = code.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let c = bytes[i];
        let start = i;
        let color = if c == b'/' && bytes.get(i + 1) == Some(&b'/') {
            i = bytes.len();
            Some(pal.comment)
        } else if c == b'"' || c == b'\'' || c == b'`' {
            i += 1;
            while i < bytes.len() && bytes[i] != c {
                i += if bytes[i] == b'\\' { 2 } else { 1 };
            }
            i = (i + 1).min(bytes.len());
            Some(pal.string)
        } else if c.is_ascii_digit() {
            while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
                i += 1;
            }
            Some(pal.number)
        } else if c.is_ascii_alphabetic() || c == b'_' {
            while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
                i += 1;
            }
            let word = &code[start..i];
            KEYWORDS.contains(&word).then_some(pal.keyword)
        } else {
            i += 1;
            None
        };
        if let Some(color) = color {
            out.push(Span::new(start, i).color(color));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pal() -> Palette {
        let c = |s| rune::hex(s).unwrap();
        Palette {
            keyword: c("#2f5bd3"),
            string: c("#4f6f58"),
            number: c("#6b6b6b"),
            comment: c("#a3a3a3"),
        }
    }

    #[test]
    fn colours_keywords_strings_numbers_and_comments() {
        let code = "const x = \"a\" + 60_000; // hi";
        let spans = spans(code, &pal());
        let texts: Vec<&str> = spans
            .iter()
            .map(|s| &code[s.start as usize..s.end as usize])
            .collect();
        assert_eq!(texts, ["const", "\"a\"", "60_000", "// hi"]);
    }
}
