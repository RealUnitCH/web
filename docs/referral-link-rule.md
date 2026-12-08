# Referral link rule (version 1)

One rule decides which invite or promo code a link carries. The website (the
landing page in the browser and the preview the Pages Function serves) and the
app apply exactly this rule. The file `referral-link-vectors.json` holds the
cases; both repositories keep a byte-identical copy and run every case against
their own implementation. Change the rule, this text and the vectors together,
in both repositories, and raise `version`.

A link yields one of three results:

- `code`: the link carries exactly one valid code;
- `none`: the link carries no code (a codeless landing, or not a referral link);
- `rejected`: the link is malformed or ambiguous. Nothing is guessed: the
  landing shows the invalid state, the preview stays generic, the app takes no
  code.

## R0 Size

The part of a link from its kind to the end of its query, without the fragment, may have at most 2048 characters; a longer link is `rejected`. For `https://realunit.app/invite/AB12CD?x=1` that part is `invite/AB12CD?x=1`; in a carrier of the app it is measured on the RealUnit link inside.

## R1 Code

A code is, after folding ASCII letters to upper case, a string that matches
`^[A-Z0-9][A-Z0-9_-]{2,31}$` (3 to 32 characters). Nothing else is folded:
no trimming, no removal of invisible or fullwidth characters, no cutting to
32 characters, no removal of trailing punctuation.

## R2 Referral links

A RealUnit link is one of:

- `http://` or `https://` with the host `realunit.app`, `www.realunit.app` or
  `dev.realunit.app` (exact, no trailing dot);
- `realunit-wallet://` or `realunit-wallet:` (the kind directly after the
  scheme).

In a nested value (after the decoding of R4), the host is the text between `//` and the next `/`, `?`, `#` or the end. A nested value with a scheme of R2 whose host contains anything other than ASCII letters, digits, `.`, `-` and `:` (a percent-escape or a non-ASCII character included) is `rejected`; it is never mapped onto a RealUnit host.

The app also receives these carriers and reads the RealUnit link inside them
with the same rule (the `#Intent;…` fragment is ignored):

- `intent://<host>/<kind>…` with a RealUnit host, and `intent://<kind>…`;
- `android-app://swiss.realunit.app/http(s)/<host>/<kind>…` with a RealUnit
  host;
- `ios-app://6759720010/realunit-wallet/<kind>…` and
  `ios-app://6759720010/<kind>…`.

The landing reads its own address by path and query; the serving host is not
checked there.

A link is first read the way a browser reads a URL (WHATWG URL standard),
because the landing and the preview only ever see that form: ASCII tab and
newline are removed, `\` counts as `/` in `http(s)` links, and dot segments
(`.`, `..`, also written `%2e`) are resolved. The rule then works on the path
and the query as still percent-encoded text.

The kind is the first path element, exactly `invite` or `promo` in lower case, because the website serves only these paths. Any other first element, `Invite` or `PROMO` included: not a referral link (`none`, no kind).

## R3 Path

After the kind, the raw (still percent-encoded) path is one of: empty, `/`,
`/SEG` or `/SEG/`, where SEG is non-empty and contains no `/`. Any other shape
(more segments, `//`) is `rejected`. `//` anywhere after the kind, also a path
of exactly `//`, is `rejected`.

SEG is percent-decoded exactly once as UTF-8. A malformed escape or invalid
UTF-8 is `rejected`. A decoded SEG equal to `index.html` (any case) carries no
code. Otherwise the decoded SEG must be a code (R1), else `rejected`. An
encoded slash (`%2F`) therefore always rejects.

## R4 Query

The raw query is split on `&`; each part at its first `=` into key and value.
`+` means a space. The key is percent-decoded; a part whose key does not decode
is ignored, as is every key not named below (keys are compared exactly,
`Code` is not `code`). The value of a named key is
percent-decoded strictly; if that fails, the link is `rejected`. Before a value is examined as a link, it is cleaned the way a browser cleans a URL: leading and trailing C0 control characters and spaces are removed, and every ASCII tab and newline is removed. A value examined as a code is not cleaned. An empty value
is ignored. Every occurrence of a key counts.

- Code keys `code`, `app-argument`, `invite`, `promo`. `invite` and `promo` must
  match the kind of the link, else `rejected`. The value must be a code (R1) or
  a RealUnit link of R2 without the app carriers (evaluated as a nested link,
  R5); anything else is `rejected`.
- Wrapper keys `utm_content`, `referrer`, `u`, `q`, `url`, `link`. A value that
  is a RealUnit link is evaluated as a nested link (R5). A value that starts
  with any other scheme (`name:`) is ignored. A value that contains `=` is read
  as a nested query (R5) in which only the code keys count. Any other value (a
  campaign name) is ignored.

## R5 Nesting

Nesting goes one level deep. A nested link must have the same kind as the
outer link, else `rejected`; a nested link that is `rejected` rejects the
outer link; a nested link with no code is `rejected` under a code key and
ignored under a wrapper key. Inside a nested link or nested query, a code key
whose value is not a code, and a wrapper key whose value is a RealUnit link or
contains `=`, are `rejected`; other wrapper values are ignored.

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
