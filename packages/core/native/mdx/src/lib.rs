use napi::bindgen_prelude::Uint32Array;
use napi_derive::napi;
use swc_next_markdown_parser::{
    Dialect, EventKind, ParseOptions, SyntaxKind::*, SyntaxRole, parse,
};

// Each record carries a tag and UTF-8 start/end. Links and code have two
// additional span pairs. End records are a single zero. See nativeMdx.ts.
#[napi]
pub fn scan(source: String) -> Option<Uint32Array> {
    let mut records = Vec::with_capacity(source.len() / 3);
    let mut scratch = Vec::new();
    let options = ParseOptions {
        dialect: Dialect::Mdx,
        ..Default::default()
    };
    let mut supported = true;
    parse(&source, options, |event| {
        if !supported {
            return;
        }
        let kind = match event.kind {
            EventKind::End(_) => {
                records.push(0);
                return;
            }
            EventKind::Start(kind) | EventKind::Token(kind) => kind,
        };
        let tag = match kind {
            Blank => return,
            Document => 1,
            Paragraph => 2,
            Text => 3,
            Strong => 4,
            CodeSpan => 5,
            Escape => 6,
            SoftBreak => 7,
            Quote => 8,
            ListItem => 9,
            List { ordered: false } => 10,
            List { ordered: true } => 11,
            Emphasis => 12,
            Delete => 13,
            Link {
                image: false,
                reference: None,
            } => 14,
            Code { fenced: true } => 16,
            MdxEsm => 17,
            MdxJsx => 18,
            MdxExpression | MdxComment => 19,
            ThematicBreak => 20,
            Heading { level, .. } => 20 + u32::from(level),
            Table => 27,
            Row { .. } => 28,
            Cell => 29,
            _ => {
                supported = false;
                return;
            }
        };
        records.extend([tag, event.span.start, event.span.end]);
        if matches!(tag, 14 | 16) {
            let parts = event.parts(&mut scratch);
            let roles = if tag == 16 {
                [SyntaxRole::Language, SyntaxRole::Metadata]
            } else {
                [SyntaxRole::Destination, SyntaxRole::Title]
            };
            for role in roles {
                records.extend(
                    parts
                        .iter()
                        .find(|part| part.role == role)
                        .map_or([0, 0], |part| [part.span.start, part.span.end]),
                );
            }
        }
    });
    supported.then(|| records.into())
}
