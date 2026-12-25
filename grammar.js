/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

module.exports = grammar({
  name: "koka",
  externals: ($) => [
    $._open_brace,
    $._close_brace,
    $._semi,
    $._raw_string,
    $._end_continuation_signal,
    $.linecomment,
    $.blockcomment,
    $._string_content,
    $._error_sentinel,
  ],
  extras: ($) => [/[ \t\r\n]/, $.linecomment, $.blockcomment],
  conflicts: ($) => [
    [$._bareopexpr],
    [$.paramid, $.qidentifier],
    [$.ctxhole, $.wildcard],
    [$.atom, $.opparams],
    [$.atom, $._finally],
    [$.varid, $._finally],
    [$.ifexpr],
    [$.opexpr],
    [$.parameters],
    [$.varid, $.handlerexpr],
    [$.varid, $.fipmod],
    [$.varid, $.opclausex],
  ],
  rules: {
    program: ($) =>
      seq(
        optional(seq(optional($._semis), "module", $.modulepath)),
        choice(
          seq($._open_brace_, optional($._semis), optional($.declarations), $._close_brace_, optional($._semis)),
          seq(optional($._semis), optional($.declarations)),
        ),
      ),
    eimport: ($) => seq(optional($.pub), $._IMPORT_EXTERN, $.externimpbody),
    import: ($) =>
      seq(optional($.pub), "import", $.modulepath, optional(choice(seq("=", $.modulepath), braced($, $.importtarget)))),
    importtarget: ($) => seq($._targetguard, $.modulepath),
    modulepath: ($) => choice($.varid, $.qvarid),
    pub: (_) => choice("pub", "public", "private"),
    _semis: ($) => prec.right(repeat1(alias($._semi, ";"))),
    declarations: ($) => lines($, choice($.import, $.eimport, $.fixitydecl, $.topdecl)),
    fixitydecl: ($) => seq(optional($.pub), $.fixity, $.identifier, repeat(seq($._comma, $.identifier))),
    fixity: ($) => choice(seq("infix", $.int), seq("infixr", $.int), seq("infixl", $.int)),
    topdecl: ($) =>
      choice(
        seq(optional($.pub), $.puredecl),
        seq(optional($.pub), $.aliasdecl),
        seq(optional($.pub), $.externdecl),
        seq(optional($.pub), $.typedecl),
        seq("abstract", $.typedecl),
      ),
    externdecl: ($) =>
      seq(optional($.inlinemod), optional($.fipmod), "extern", $.qidentifier, $.externtype, $.externbody),
    externtype: ($) =>
      choice(
        seq(":", $.typescheme),
        seq(optional($.typeparams), $._open_round_brace, optional($.parameters), ")", optional($.annotres)),
      ),
    externbody: ($) => braced($, $.externstat),
    externstat: ($) => seq(optional($._targetguard), optional($.externinline), $.string),
    externinline: ($) => "inline",
    externimpbody: ($) => choice(seq("=", $.externimp), braced($, $.externimp)),
    externimp: ($) => seq(optional($._targetguard), choice(seq($.varid, $.string), braced($, $.externval))),
    externval: ($) => seq($.varid, "=", $.string),
    externtarget: ($) => choice("cs", "js", "c", "default"),
    _targetguard: ($) => choice(seq($.externtarget, optional($.externattrs)), $.externattrs),
    externattrs: ($) => seq($._open_square_brace, optional(sepComma($, $.externattr)), "]"),
    externattr: ($) => seq($._attrname, "=", $._attrname, repeat(seq("|", $._attrname))),
    _attrname: ($) => choice($.varid, $.string),
    aliasdecl: ($) => seq("alias", $.typeid, optional($.typeparams), optional($.kannot), "=", $.type),
    typedecl: ($) =>
      choice(
        field(
          "type",
          seq(optional($.typemod), "type", $.typeid, optional($.typeparams), optional($.kannot), optional($.typebody)),
        ),
        field(
          "struct",
          seq(
            optional($.structmod),
            "struct",
            $.typeid,
            optional($.typeparams),
            optional($.kannot),
            optional($.conparams),
          ),
        ),
        field(
          "effect_multiple",
          seq(optional($.effectmod), "effect", $.varid, optional($.typeparams), optional($.kannot), $.opdecls),
        ),
        field(
          "effect_single",
          seq(optional($.effectmod), "effect", optional($.typeparams), optional($.kannot), $.operation),
        ),
        field(
          "named_effect_multiple",
          seq("named", optional($.effectmod), "effect", $.varid, optional($.typeparams), optional($.kannot), $.opdecls),
        ),
        field(
          "named_effect_single",
          seq("named", optional($.effectmod), "effect", optional($.typeparams), optional($.kannot), $.operation),
        ),
        seq(
          "named",
          optional($.effectmod),
          "effect",
          $.varid,
          optional($.typeparams),
          optional($.kannot),
          "in",
          $.type,
          $.opdecls,
        ),
      ),
    typemod: ($) => choice($.structmod, "open", "extend", "co", "div", "rec", "lazy"),
    structmod: ($) => choice("value", "reference", "ref"),
    effectmod: ($) =>
      choice("scoped", seq(optional("scoped"), choice("div", "rec", "linear", seq("linear", choice("div", "rec"))))),
    typebody: ($) => braced($, optional($.constructors), true),
    typeid: ($) =>
      choice(
        seq($._open_round_brace, optional($._commas), ")"),
        seq($._open_square_brace, "]"),
        seq($._open_angle_brace, ">"),
        seq($._open_angle_brace, "|", ">"),
        $.varid,
        "ctx",
      ),
    _commas: ($) => repeat1($._comma),
    _comma: ($) => prec.right(seq(",", optional($._end_continuation_signal))),
    constructors: ($) => lines($, $.constructor),
    constructor: ($) =>
      choice(
        seq(optional($.pub), optional($.con), $._qconstructor, optional($.typeparams), optional($.conparams)),
        seq(
          optional($.pub),
          "lazy",
          optional($.con),
          $.conid,
          optional($.typeparams),
          optional($.conparams),
          "->",
          $._blockexpr,
        ),
      ),
    con: ($) => "con",
    conparams: ($) =>
      choice(
        seq($._open_round_brace, optional(seq($.parameters, optional($._comma))), ")"),
        braced($, optional($.sconparams), true),
      ),
    sconparams: ($) => lines($, $.parameter),
    opdecls: ($) => braced($, optional($.operations), true),
    operations: ($) => lines($, $.operation),
    operation: ($) =>
      choice(
        seq(optional($.pub), "val", $.identifier, optional($.typeparams), ":", $.tatomic),
        seq(
          optional($.pub),
          "fun",
          $.identifier,
          optional($.typeparams),
          $._open_round_brace,
          optional($.pparameters),
          ")",
          ":",
          $.tatomic,
        ),
        seq(
          optional($.pub),
          optional($.controlmod),
          // `except` and `brk` are deprecated spellings of `final ctl`
          choice("ctl", "control", "except", "brk"),
          $.identifier,
          optional($.typeparams),
          $._open_round_brace,
          optional($.pparameters),
          ")",
          ":",
          $.tatomic,
        ),
      ),
    puredecl: ($) =>
      choice(
        field("val", seq(optional($.inlinemod), "val", $.binder, "=", $._blockexpr)),
        field(
          "fun",
          seq(optional($.inlinemod), optional($.fipmod), "fun", optional($.inlinemod), $.qidentifier, $.funbody),
        ),
      ),
    inlinemod: ($) => choice("inline", "noinline"),
    fipmod: ($) =>
      choice(
        seq(optional($.tailmod), "fip", optional($.fiplimit)),
        seq(optional($.tailmod), "fbip", optional($.fiplimit)),
        $.tailmod,
      ),
    fiplimit: ($) => choice(seq($._open_round_brace, $.int, ")"), seq($._open_round_brace, "_", ")")),
    tailmod: ($) => "tail",
    fundecl: ($) => seq($.identifier, $.funbody),
    binder: ($) => seq($.qidentifier, optional(seq(":", $.type))),
    funbody: ($) =>
      choice(
        seq(optional($.typeparams), $._open_round_brace, optional($.pparameters), ")", $.bodyexpr),
        seq(
          optional($.typeparams),
          $._open_round_brace,
          optional($.pparameters),
          ")",
          ":",
          $.tresult,
          optional($.qualifier),
          $.block,
        ),
      ),
    annotres: ($) => seq(":", $.tresult),
    block: ($) => braced($, $.statement),
    statement: ($) => choice($.decl, $.withstat, seq($.withstat, "in", $._blockexpr), $.returnexpr, $.basicexpr),
    decl: ($) =>
      choice(
        field("fun", seq(optional($.inlinemod), optional($.fipmod), "fun", $.fundecl)),
        field("val", seq("val", $._apattern, "=", $._blockexpr)),
        field("var", seq("var", $.binder, ":=", $._blockexpr)),
      ),
    bodyexpr: ($) => choice($._blockexpr, seq("->", $._blockexpr)),
    _blockexpr: ($) => $.expr,
    expr: ($) => choice($.withexpr, $.block, $.returnexpr, $.valexpr, $.basicexpr),
    basicexpr: ($) => choice($.ifexpr, $.matchexpr, $.handlerexpr, $.fnexpr, $.opexpr),
    matchexpr: ($) => seq(optional("lazy"), "match", $.ntlexpr, braced($, optional($.matchrules), true)),
    fnexpr: ($) => seq("fn", $.funbody),
    returnexpr: ($) => seq("return", $.expr),
    ifexpr: ($) =>
      choice(
        seq("if", $.ntlexpr, choice(seq("then", $._blockexpr), $.block), optional($.elifs)),
        seq("if", $.ntlexpr, "return", $.expr),
        // Deprecated but accepted: the branch on the same line without `then`
        prec.dynamic(-1, seq("if", $.ntlexpr, alias($._bareexpr, $.basicexpr), optional($.elifs))),
      ),
    elifs: ($) =>
      prec.right(
        choice(
          seq(
            repeat1(
              seq("elif", $.ntlexpr, choice(seq("then", $._blockexpr), $.block, alias($._bareexpr, $.basicexpr))),
            ),
            optional(seq("else", $._blockexpr)),
          ),
          seq("else", $._blockexpr),
        ),
      ),
    valexpr: ($) => seq("val", $._apattern, "=", $._blockexpr, "in", $.expr),
    opexpr: ($) =>
      sep1(
        seq(
          repeat(choice("!", "~")),
          $.atom,
          repeat(
            choice(
              field("call", seq($._open_round_brace, optional($.arguments), ")")),
              field("index", seq($._open_square_brace, optional($.arguments), "]")),
              field("dot", seq(".", $.name)),
              field("dotcall", seq(".", $._open_round_brace, optional($.arguments), ")")),
              field("trailing_lambda", $.block),
              field("trailing_lambda", $.fnexpr),
            ),
          ),
        ),
        $._qoperator,
      ),
    // A branch without `then` cannot start with `(` or `[`, which would apply or
    // index the condition
    _bareexpr: ($) => alias($._bareopexpr, $.opexpr),
    _bareopexpr: ($) =>
      sep1(
        seq(
          repeat(choice("!", "~")),
          alias($._bareatom, $.atom),
          repeat(
            choice(
              field("call", seq($._open_round_brace, optional($.arguments), ")")),
              field("index", seq($._open_square_brace, optional($.arguments), "]")),
              field("dot", seq(".", $.name)),
              field("dotcall", seq(".", $._open_round_brace, optional($.arguments), ")")),
              field("trailing_lambda", $.block),
              field("trailing_lambda", $.fnexpr),
            ),
          ),
        ),
        $._qoperator,
      ),
    _bareatom: ($) => choice($.name, $.literal),
    ntlexpr: ($) =>
      sep1(
        seq(
          repeat(choice("!", "~")),
          $.atom,
          repeat(
            choice(
              field("call", seq($._open_round_brace, optional($.arguments), ")")),
              field("index", seq($._open_square_brace, optional($.arguments), "]")),
              field("dot", seq(".", $.name)),
              field("dotcall", seq(".", $._open_round_brace, optional($.arguments), ")")),
            ),
          ),
        ),
        $._qoperator,
      ),
    atom: ($) =>
      choice(
        $.name,
        $.literal,
        $.mask,
        seq($._open_round_brace, optional($.aexprs), ")"),
        seq($._open_square_brace, optional($.cexprs), "]"),
        $.ctxexpr,
        $.ctxhole,
      ),
    name: ($) => choice($.qidentifier, $._qconstructor, $.qimplicit),
    literal: ($) => choice($.int, $.float, $.char, $.string),
    mask: ($) => seq(choice("mask", "inject"), optional($.behindmod), $._open_angle_brace, sepComma($, $.tbasic), ">"),
    behindmod: ($) => "behind",
    ctxexpr: ($) => seq("ctx", $.atom),
    ctxhole: ($) => "_",
    arguments: ($) => seq($.argument, repeat(seq($._comma, $.argument))),
    argument: ($) =>
      choice(seq($.expr, optional($.annot)), seq($.identifier, "=", $.expr), seq($.qimplicit, "=", $.expr)),
    parameters: ($) => sepComma($, $.parameter),
    parameter: ($) =>
      seq(
        optional($.borrow),
        optional($.pub),
        optional(choice($.paramid, $.qimplicit)),
        ":",
        optional("?"),
        $.type,
        optional(seq("=", $.expr)),
      ),
    paramid: ($) => choice($.identifier, $.wildcard),
    borrow: ($) => "^",
    pparameters: ($) => seq($.pparameter, repeat(seq($._comma, $.pparameter))),
    pparameter: ($) =>
      choice(
        seq(optional($.borrow), $.pattern),
        // `?int` is the optional type, as in `y : ?int = 1`.
        seq(optional($.borrow), $.pattern, ":", optional("?"), $.type),
        seq(optional($.borrow), $.pattern, ":", optional("?"), $.type, "=", $.expr),
        seq(optional($.borrow), $.pattern, "=", $.expr),
        seq(optional($.borrow), $.qimplicit),
        seq(optional($.borrow), $.qimplicit, ":", $.type),
      ),
    aexprs: ($) => seq($._aexpr, repeat(seq($._comma, $._aexpr)), optional($._comma)),
    cexprs: ($) => seq($._aexpr, repeat(seq($._comma, $._aexpr)), optional($._comma)),
    _aexpr: ($) => seq($.expr, optional($.annot)),
    annot: ($) => seq(":", $.typescheme),
    _qoperator: ($) => $.op,
    qidentifier: ($) => choice($.qvarid, $.qidop, $.identifier),
    identifier: ($) => choice($.varid, $.idop),
    wildcard: ($) => choice($._WILDCARDID, "_"),
    qimplicit: ($) => $._IMPLICITID,
    qvarid: ($) => $.qid,
    varid: ($) =>
      choice(
        $.id,
        "c",
        "cs",
        "js",
        "file",
        "inline",
        "noinline",
        "open",
        "extend",
        "linear",
        "behind",
        "value",
        "reference",
        "scoped",
        "initially",
        "finally",
        "div",
        "co",
        "fip",
        "fbip",
        "tail",
        "lazy",
      ),
    _qconstructor: ($) => choice($.conid, $.qconid),
    qconid: ($) => $.qconid,
    conid: ($) => $.conid,
    op: ($) => choice($.OP, ">", $._open_angle_brace, "|", ":="),
    matchrules: ($) => lines($, $.matchrule),
    matchrule: ($) =>
      seq($.patterns, choice(repeat1(seq("|", $.expr, "->", $._blockexpr)), seq("->", $._blockexpr), $.block)),
    patterns: ($) => seq($.pattern, repeat(seq($._comma, $.pattern))),
    apatterns: ($) => seq($._apattern, repeat(seq($._comma, $._apattern))),
    _apattern: ($) => seq($.pattern, optional($.annot)),
    pattern: ($) =>
      seq(
        repeat(seq($.identifier, "as")),
        choice(
          $.identifier,
          $.qvarid,
          field("constructor", $._qconstructor),
          field("constructor", seq($._qconstructor, $._open_round_brace, optional($.patargs), ")")),
          field("tuple", seq($._open_round_brace, optional($.apatterns), ")")),
          field("list", seq($._open_square_brace, optional($.apatterns), "]")),
          $.literal,
          $.wildcard,
        ),
      ),
    patargs: ($) => choice(seq(optional($.patargs), $._comma, $.patarg), $.patarg),
    patarg: ($) => choice(seq($.identifier, "=", $._apattern), $._apattern),
    handlerexpr: ($) =>
      choice(
        seq(optional(choice($.override, "named")), "handler", optional($.witheff), optional("scoped"), $._handlerbody),
        seq(
          optional(choice($.override, "named")),
          "handle",
          optional($.witheff),
          optional("scoped"),
          $.ntlexpr,
          $._handlerbody,
        ),
      ),
    _handlerbody: ($) => choice($.opclauses, $.opclause),
    override: ($) => "override",
    witheff: ($) => seq($._open_angle_brace, $._anntype, ">"),
    withstat: ($) =>
      choice(
        seq("with", $.basicexpr),
        seq("with", optional($.override), optional($.witheff), alias($._finally, $.opclausex)),
        seq("with", choice($.binder, $.wildcard), choice("<-", "="), $.basicexpr),
        seq("with", optional($.override), optional($.witheff), $.opclause),
        seq("with", optional($.override), optional($.witheff), $.opclauses),
        seq("with", $.binder, choice("<-", "="), optional($.witheff), $.opclause),
        seq("with", $.binder, choice("<-", "="), optional($.witheff), $.opclauses),
      ),
    withexpr: ($) => seq($.withstat, "in", $._blockexpr),
    opclauses: ($) => braced($, $.opclausex),
    opclausex: ($) =>
      choice(
        $._finally,
        seq("initially", $._open_round_brace, $.opparam, ")", $.bodyexpr),
        $.opclause,
        // Deprecated forms the compiler still accepts: an operation without `fun`/`ctl`, and `return x`.
        seq($.qidentifier, $.opparams, $.bodyexpr),
        seq("return", $.paramid, $.bodyexpr),
      ),
    // `finally ()` may be written with an empty parameter list
    _finally: ($) => prec.dynamic(1, seq("finally", optional(seq($._open_round_brace, ")")), $.bodyexpr)),
    opclause: ($) =>
      choice(
        seq("val", $.qidentifier, "=", $._blockexpr),
        seq("val", $.qidentifier, ":", $.type, "=", $._blockexpr),
        seq("fun", $.qidentifier, optional($.opparams), $.bodyexpr),
        seq(
          choice(
            seq(optional($.controlmod), "ctl"),
            // Deprecated
            "brk",
            "control",
            "rcontrol",
            "rawctl",
            "except",
          ),
          $.qidentifier,
          optional($.opparams),
          $.bodyexpr,
        ),
        seq("return", $._open_round_brace, $.opparam, ")", $.bodyexpr),
      ),
    controlmod: ($) => choice("final", "raw"),
    opparams: ($) => seq($._open_round_brace, optional(seq($.opparam, repeat(seq($._comma, $.opparam)))), ")"),
    opparam: ($) => choice($.paramid, seq($.paramid, ":", $.type)),
    tbinder: ($) => seq($.varid, optional($.kannot)),
    typescheme: ($) => seq(optional($.someforalls), $._tarrow, optional($.qualifier)),
    type: ($) => seq(optional($.someforalls), $._tarrow, optional($.qualifier)),
    someforalls: ($) =>
      choice(seq("some", $.typeparams, "forall", $.typeparams), seq("some", $.typeparams), seq("forall", $.typeparams)),
    typeparams: ($) => seq($._open_angle_brace, optional(seq($.tbinder, repeat(seq($._comma, $.tbinder)))), ">"),
    qualifier: ($) => seq("with", $._open_round_brace, $.predicate, repeat(seq($._comma, $.predicate)), ")"),
    predicate: ($) => $._typeapp,
    _tarrow: ($) => choice(seq($.tatomic, "->", $.tresult), $.tatomic),
    tresult: ($) => choice(seq($.tatomic, $.tbasic), $.tatomic),
    tatomic: ($) =>
      choice(
        $.tbasic,
        seq($._open_angle_brace, $.targuments, "|", $.tatomic, ">"),
        seq($._open_angle_brace, optional($.targuments), ">"),
      ),
    tbasic: ($) =>
      choice(
        $._typeapp,
        seq($._open_round_brace, optional($.tparams), ")"),
        seq($._open_square_brace, $._anntype, "]"),
      ),
    _typeapp: ($) => choice($.typecon, seq($.typecon, $._open_angle_brace, optional($.targuments), ">")),
    typecon: ($) =>
      choice(
        $.varid,
        $.qvarid,
        $.wildcard,
        seq($._open_round_brace, $._commas, ")"),
        seq($._open_square_brace, "]"),
        seq($._open_round_brace, "->", ")"),
        "ctx",
      ),
    tparams: ($) => seq($.tparam, repeat(seq($._comma, $.tparam))),
    tparam: ($) => choice(seq(choice($.identifier, $.qimplicit), ":", optional("?"), $._anntype), $._anntype),
    targuments: ($) => seq($._anntype, repeat(seq($._comma, $._anntype))),
    _anntype: ($) => seq($.type, optional($.kannot)),
    kannot: ($) => seq("::", $.kind),
    kind: ($) =>
      seq(
        repeat(seq($.katom, "->")),
        choice(seq($._open_round_brace, $.kind, repeat(seq($._comma, $.kind)), ")", "->", $.katom), $.katom),
      ),
    katom: ($) => $.conid,
    _open_brace_: ($) => alias($._open_brace, "{"),
    _close_brace_: ($) => alias($._close_brace, "}"),
    _open_square_brace: ($) => prec.right(seq("[", optional($._end_continuation_signal))),
    _open_angle_brace: ($) => prec.right(seq("<", optional($._end_continuation_signal))),
    _open_round_brace: ($) => prec.right(seq("(", optional($._end_continuation_signal))),
    _IMPORT_EXTERN: ($) => choice(seq("import", "extern"), seq("extern", "import"), seq("extern", "include")),
    // Character classes
    _symbols: (_) => /[$%&*+!\\^#~=.\-:|<>]+|\//,
    conid: (_) => /@?[A-Z][a-zA-Z0-9_@-]*'*/,
    id: (_) => /@?[a-z][a-zA-Z0-9_@-]*'*/,
    escape: (_) => token.immediate(/\\([nrt\\"']|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{6})/),

    // Numbers
    float: (_) =>
      choice(
        /-?(0|[1-9](_?[0-9]+(_[0-9]+)*)?)((\.[0-9]+(_[0-9]+)*)?[eE][-+]?[0-9]+|\.[0-9]+(_[0-9]+)*)/,
        /-?0[xX][0-9a-fA-F]+(_[0-9a-fA-F]+)*((\.[0-9a-fA-F]+(_[0-9a-fA-F]+)*)?[pP][-+]?[0-9]+|\.[0-9a-fA-F]+(_[0-9a-fA-F]+)*)/,
      ),
    int: (_) => choice(/-?(0|[1-9](_?[0-9]+(_[0-9]+)*)?)/, /-?0[xX][0-9a-fA-F]+(_[0-9a-fA-F]+)*/),

    // Identifiers and operators
    qconid: (_) => /([a-z][a-zA-Z0-9_@-]*'*\/)+(#([a-z][a-zA-Z0-9_@-]*'*\/)*)?@?[A-Z][a-zA-Z0-9_@-]*'*/,
    qid: (_) => /([a-z][a-zA-Z0-9_@-]*'*\/)+(#([a-z][a-zA-Z0-9_@-]*'*\/)*)?@?[a-z][a-zA-Z0-9_@-]*'*/,
    qidop: (_) => /([a-z][a-zA-Z0-9_@-]*'*\/)+(#([a-z][a-zA-Z0-9_@-]*'*\/)*)?\(([$%&*+@!\\^#~=.\-:?|<>]+|\/)\)/,
    idop: (_) => token(seq("(", /[$%&*+@!\\^#~=.\-:?|<>]+|\//, ")")),
    OP: ($) => prec.right(seq($._symbols, optional($._end_continuation_signal))),
    _WILDCARDID: (_) => /_[a-zA-Z0-9_@-]*/,
    _IMPLICITID: (_) => /\.?\?([a-z][a-zA-Z0-9_@-]*'*\/)*(@?[a-z][a-zA-Z0-9_@-]*'*|\(([$%&*+@!\\^#~=.\-:?|<>]+|\/)\))/,

    // String
    string: ($) => choice($._raw_string, seq('"', repeat(choice($._string_content, $.escape)), token.immediate('"'))),
    char: ($) => seq("'", choice(token.immediate(/[^\\']/), $.escape), token.immediate("'")),
  },
});

/**
 * Creates a rule to match one or more of the rules separated by a seperator
 *
 * @param {Rule} rule
 * @param {Rule} sep
 *
 * @return {SeqRule}
 *
 */
function sep1(rule, sep) {
  return seq(rule, repeat(seq(sep, rule)));
}

/**
 * Terminator-separated lines; the last terminator is optional.
 *
 * @param {GrammarSymbols<string>} $
 * @param {RuleOrLiteral} rule
 */
function lines($, rule) {
  return prec.right(seq(rule, repeat(seq($._semis, rule)), optional($._semis)));
}

/**
 * A layout block.
 *
 * @param {GrammarSymbols<string>} $
 * @param {RuleOrLiteral} rule
 * @param {boolean} [whole] whether `rule` already covers every line
 */
function braced($, rule, whole = false) {
  return seq($._open_brace_, optional($._semis), whole ? rule : optional(lines($, rule)), $._close_brace_);
}

/**
 * Comma-separated list.
 *
 * @param {GrammarSymbols<string>} $
 * @param {RuleOrLiteral} rule
 */
function sepComma($, rule) {
  return seq(rule, repeat(seq($._comma, rule)));
}
