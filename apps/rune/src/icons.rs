//! Line icons (stroke style, 24 px grid) drawn with `currentColor`.

use rune::Icon;

macro_rules! icon {
    ($name:ident, $id:literal, $paths:expr) => {
        pub static $name: Icon = Icon::svg(
            $id,
            concat!(
                "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" ",
                "stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" ",
                "stroke-linejoin=\"round\">",
                $paths,
                "</svg>"
            ),
        );
    };
}

icon!(
    BACK,
    "back",
    r#"<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>"#
);
icon!(
    SETTINGS,
    "settings",
    concat!(
        r#"<circle cx="12" cy="12" r="3"/>"#,
        r#"<path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1"/>"#,
        r#"<path d="M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>"#
    )
);
icon!(CHEVRON_DOWN, "chevron-down", r#"<path d="m6 9 6 6 6-6"/>"#);
icon!(
    CHEVRON_RIGHT,
    "chevron-right",
    r#"<path d="m9 18 6-6-6-6"/>"#
);
icon!(
    FILE,
    "file",
    r#"<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/>"#
);
icon!(
    FILTER,
    "filter",
    r#"<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>"#
);
icon!(
    ARROW_UP,
    "arrow-up",
    r#"<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>"#
);
icon!(
    ARROW_DOWN,
    "arrow-down",
    r#"<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>"#
);
icon!(
    NOTE,
    "note",
    r#"<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>"#
);
icon!(
    LAYERS,
    "layers",
    r#"<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>"#
);
icon!(
    DOC,
    "doc",
    concat!(
        r#"<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/>"#,
        r#"<path d="M8 13h8M8 17h8M8 9h2"/>"#
    )
);
icon!(
    PENCIL,
    "pencil",
    r#"<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>"#
);
icon!(
    HELP,
    "help",
    concat!(
        r#"<circle cx="12" cy="12" r="10"/>"#,
        r#"<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>"#
    )
);
icon!(
    CLOSE,
    "close",
    r#"<path d="M18 6 6 18"/><path d="m6 6 12 12"/>"#
);
icon!(CHECK, "check", r#"<path d="M20 6 9 17l-5-5"/>"#);
icon!(
    COPY,
    "copy",
    concat!(
        r#"<rect x="9" y="9" width="13" height="13" rx="2"/>"#,
        r#"<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>"#
    )
);
icon!(PLUS, "plus", r#"<path d="M5 12h14"/><path d="M12 5v14"/>"#);
icon!(
    EYE,
    "eye",
    r#"<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>"#
);
