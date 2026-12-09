# Referral link rule (version 1)

One rule decides which invite or promo code a link carries. The website (the
landing page in the browser and the preview the Pages Function serves) and the
app apply exactly this rule. The file `referral-link-vectors.json` holds the
cases; both repositories keep a byte-identical copy and run every case against
their own implementation. Change the rule, this text and the vectors together,
in both repositories; once a version has been released, a change raises
`version`.

A link yields one of three results:

- `code`: the link carries exactly one valid code;
- `none`: the link carries no code (a codeless landing, or not a referral link);
- `rejected`: the link is malformed or ambiguous. Nothing is guessed: the
  landing shows the invalid state, the preview stays generic, the app takes no
  code.

## R0 Size

The part of a link from its kind to the end of its query, without the fragment,
may count at most 2048; a longer link is `rejected`. It is counted character by
character: a valid percent-escape `%XX` counts 3; each of the characters space
`"` `'` `<` `>` `\` `^` `` ` `` `{` `|` `}` `[` `]` and a `%` that does not start
a valid escape counts 3; a character outside printable ASCII counts 3 for each
byte of its UTF-8 encoding; every other character counts 1. So a character
counts the same whether it arrives escaped or not. For
`https://realunit.app/invite/AB12CD?x=1` that part is `invite/AB12CD?x=1`; in a
carrier of the app it is counted on the RealUnit link inside. The same limit
applies to a link nested in a query value or in the install referrer, counted
literally from its kind to the end of its query.

## R1 Code

A code is, after folding ASCII letters to upper case, a string that matches
`^[A-Z0-9][A-Z0-9_-]{2,31}$` (3 to 32 characters). Nothing else is folded:
no trimming, no removal of invisible or fullwidth characters, no cutting to
32 characters, no removal of trailing punctuation.

## R2 Referral links

A RealUnit link is one of:

- `http://` or `https://` with the host `realunit.app`, `www.realunit.app` or
  `dev.realunit.app` (exact, no trailing dot, no port other than the
  default port of the scheme);
- `realunit-wallet://` or `realunit-wallet:` (the kind directly after the
  scheme).

The app also receives these carriers and reads the RealUnit link inside them
with the same rule (the `#Intent;…` fragment is ignored):

- `intent://<host>/<kind>…` with a RealUnit host, and `intent://<kind>…`;
- `android-app://swiss.realunit.app/http(s)/<host>/<kind>…` with a RealUnit
  host;
- `ios-app://6759720010/realunit-wallet/<kind>…` and
  `ios-app://6759720010/<kind>…`.

The landing reads its own address by path and query; the serving host is not
checked there. The website serves a landing only for the literal paths
`/invite`, `/invite/…`, `/promo` and `/promo/…`; any other path, an escaped
kind such as `/%69nvite/…` included, shows no code: the page makes no lookup
and no served tag carries a code (the site answers with its 404 page where the
platform routes such a path to it).

The outer link is first read the way a browser reads a URL (WHATWG URL standard),
because the landing and the preview only ever see that form: ASCII tab and
newline are removed, `\` counts as `/` in `http(s)` links, and dot segments
(`.`, `..`, also written `%2e`) are resolved. Then, in the path and the query
of the outer link, every percent-escape of an unreserved character (an ASCII
letter or digit, `-`, `.`, `_`, `~`) is replaced by that character, in one
pass from left to right that does not look at its own result again; in the
same pass a `%` that is not followed by two hex digits is written as `%25`, so
`%%33D` reads as `%253D` and never forms a new escape. So
`/%69nvite/AB%31CD` reads as `/invite/AB1CD`; the app receives links only in
this form. The rule then works on the path and the query as still
percent-encoded text, and R0 counts this form. A link nested in a query value
is not read that way but literally (R5). After these steps, once the kind is found (and after the size check of R0), a link whose path or query still holds an escaped tab, newline or carriage return (`%09`, `%0A`, `%0D`, hex digits in any case) is `rejected`; a path without a kind stays `none`. The steps above remove these characters only where they stand unescaped.

The app receives links from the operating system as text and reads the outer
link with exactly these steps: leading and trailing C0 control characters and
spaces are removed, ASCII tab and newline are removed, every character outside
ASCII in the path and the query is percent-encoded as UTF-8, `\` counts as `/`
before the first `?` (in `http(s)` links and in the app-only forms alike), dot
segments of the path are resolved (also in the opaque form
`realunit-wallet:<kind>/…`), an empty userinfo (an `@` with nothing before it at
the start of the authority) is dropped, an empty port (a `:` with nothing after
it at the end of the authority) is dropped, escapes of
unreserved characters are replaced as above, and the scheme and the host are
compared in lower case. In `realunit-wallet://` and `intent://<kind>` links the
kind stands where a host would stand; there it is compared in lower case too.
A link whose host contains a character outside ASCII is not a RealUnit link.
The app's link parser (Dart's `Uri`) applies these steps too, but a link that holds spaces or control characters, or `http:` or `https:` not followed by exactly `//`, can read differently there: such a link can carry no code in the app where its raw text carries one, or rarely a code its raw text does not carry, but never a different code.

The kind is the first path element, exactly `invite` or `promo` in lower case, because the website serves only these paths. Any other first element, `Invite` or `PROMO` included: not a referral link (`none`, no kind).

## R3 Path

After the kind, the raw (still percent-encoded) path is one of: empty, `/`,
`/SEG` or `/SEG/`, where SEG is non-empty and contains no `/`. Any other shape
(more segments, `//`) is `rejected`. `//` anywhere after the kind, also a path
of exactly `//`, is `rejected`.

SEG is percent-decoded exactly once as UTF-8. A malformed escape or invalid
UTF-8 is `rejected`. A decoded SEG equal to `index.html` (ASCII letters in any case) carries no
code. Otherwise the decoded SEG must be a code (R1), else `rejected`. An
encoded slash (`%2F`) therefore always rejects.

## R4 Query

The query is the raw text after the first `?` up to the fragment. It is split
on `&`, and each part at its first `=` into key and value (a part without `=`
has an empty value). In key and value `+` means a space. The key is
percent-decoded; a part whose key does not decode is ignored, as is every key
not named below (keys are compared exactly, `Code` is not `code`). The value of
a named key is percent-decoded once, strictly as UTF-8; decoding keeps every character, a
leading byte-order mark (U+FEFF) included; if that fails, the link is
`rejected`. An empty value is ignored. Every occurrence of a key counts.
Values are never trimmed or cleaned in any other way.

A decoded value that starts with `http://`, `https://` or `realunit-wallet:`
(ASCII letters in any case) is a link value and is read as a nested link (R5).

- Code keys `code`, `app-argument`, `invite`, `promo`. `invite` and `promo` must
  match the kind of the link, else `rejected`. The value must be a code (R1) or
  a link value; anything else is `rejected`. A nested link that is foreign or
  carries no code is `rejected` here.
- Wrapper keys `utm_content`, `referrer`, `u`, `q`, `url`, `link`. A link value
  is read as a nested link; if it is foreign or carries no code, it is ignored.
  Any other value that contains `=` is read as a nested query (R5). Any other
  value (a campaign name, text with another scheme) is ignored.

## R5 Nesting

Nesting goes one level deep, and nested text is read literally, not the way a
browser reads a URL: no characters are removed, `\` is an ordinary character,
dot segments are not resolved. None of the steps R2 applies to the outer link
applies to a nested link: escapes stay as they are, a kind must be written in
lower case, and a host with any port is foreign.

A nested link: after `http://` or `https://` comes the host, up to the first
`/`, `?`, `#` or the end; unless it equals `realunit.app`, `www.realunit.app` or
`dev.realunit.app` (ASCII letters in any case), the nested link is foreign. After
`realunit-wallet:` an optional `//` follows. The path then runs up to the first
`?` or `#`; after one leading `/` is removed, its first element (up to the next
`/`) must be exactly `invite` or `promo`, else the nested link is foreign. The
rest of the path follows R3. The query of a nested link is the text between the
first `?` and the next `#`; anything from `#` on is ignored.

A nested query is the whole wrapper value, split as in R4; a leading `?` is not
removed, so it becomes part of the first key.

The query of a nested link and a nested query are read with R4, except that
nothing nests further: a value under a code key must be a code (R1), else
`rejected`; a value under a wrapper key that is a link value or contains `=` is
`rejected`, any other wrapper value is ignored.

A nested link, and an `invite` or `promo` key in a nested query, must have the
same kind as the outer link, else `rejected`. Any `rejected` step inside a
nested value rejects the outer link.

## R6 Fragment

The fragment (`#…`) is ignored. The edge never sees it, so it must not change
the code.

## R7 Result

Any `rejected` step rejects the whole link. Otherwise the codes found in the
path and the query are compared: none gives `none`, one distinct code gives
`code`, two or more distinct codes give `rejected`.

## R8 Install referrer (app only)

The Play install referrer is a query string. If it contains no `=` but
contains `%3D` (any case), it is percent-decoded once first. It is then read
with R4 and R7 without an outer kind: `invite` gives the kind invite, `promo`
the kind promo, `code` keeps the kind open; two different kinds are
`rejected`. A referrer that cannot be read is `none` and never stops the app.
