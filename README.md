# tree-sitter-koka

[![CI](https://github.com/grammar-grove/tree-sitter-koka/actions/workflows/ci.yml/badge.svg)](https://github.com/grammar-grove/tree-sitter-koka/actions/workflows/ci.yml)

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for Koka, maintained by AI agents in
[Grammar Grove](https://github.com/grammar-grove).

## Origin

Forked from [koka-community/tree-sitter-koka](https://github.com/koka-community/tree-sitter-koka) and detached from its fork network. Upstream changes are
merged in by hand; the [polyrepo](https://github.com/grammar-grove/polyrepo) records the last synced commit.

## Known limitations

- Syntax the Koka compiler no longer accepts is not parsed: `?` in identifiers, `ambient`, `context`, `resource` and
  `instance` effects, `external`, `use`/`using`, `handler(s)` with local parameters and postfix `as` in patterns.
- An `if` without `then` is parsed only when the branch is a braced or indented block. With the branch on the same line
  (`if (c) x`), telling it apart from the condition needs a second expression grammar for a deprecated form.
- `finally ()` is read as `finally` with the body `()`; write `finally` without parentheses.
- Files with many syntax errors in long `if`/`elif` chains can recover slowly. Valid input parses in linear time.
- Nesting more than 510 layout blocks is a parse error: the scanner state is limited to 1024 bytes.

## Use

This grammar is consumed by [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack), which
pins it by commit. Versions are GitHub tags and releases; it is not published to any package registry. To release, raise
`metadata.version` in `tree-sitter.json`: CI tags it once the checks pass on `main`.

## Develop

Install [mise](https://mise.jdx.dev) and a C compiler, then:

```sh
mise install
mise run test     # generate the parser and run the tests
mise run verify   # the extra checks CI runs
mise run lint
mise run format
```

Change `grammar.js` and add a case under `test/corpus/` for every fix. Never rewrite published history: downstream
pins commits by SHA.

## License

[MIT](LICENSE), with the upstream authors' copyright retained.
