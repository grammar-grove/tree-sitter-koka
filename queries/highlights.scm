; Comment

[
  (linecomment)
  (blockcomment)
] @comment

; Literals

(string) @string
(char) @constant.character

(escape) @string.escape

(float) @constant.numeric.float
(int) @constant.numeric.int

; Delimiters

(matchrule "|" @punctuation.delimiter)

(tatomic "|" @punctuation.delimiter)

[
  ","
  "->"
  "."
  ":"
  "::"
  "<-"
  ";"
] @punctuation.delimiter

[
  "<"
  ">"
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

; Keywords

[
  "as"
  (externtarget)
  "forall"
  "handle"
  "handler"
  "inject"
  "in"
  "infix"
  "infixl"
  "infixr"
  "mask"
  (behindmod)
  (pub)
  "some"
] @keyword

; Lazy constructor
(constructor
  "lazy" @keyword)

; Lazy match
(matchexpr
  "lazy" @keyword)

(ctxexpr
  "ctx" @keyword)

[
  (con)
  "ctl"
  "brk"
  "control"
  "rcontrol"
  "rawctl"
  "except"
  "fn"
  "fun"
] @keyword.function

"with" @keyword.control

[
  "elif"
  "else"
  "if"
  "match"
  "then"
] @keyword.control.conditional

[
  "import"
  ;"include"
  "module"
] @keyword.import

[
  "alias"
  "effect"
  "struct"
  "type"
  "val"
  "var"
] @keyword.storage.type

[
  "abstract"
  "extern"
  "final"
  "scoped"
  (inlinemod)
  (externinline)
  (typemod)
  (structmod)
  (effectmod)
  "named"
  (override)
  (controlmod)
  (tailmod)
] @keyword.storage.modifier

(fipmod
  ["fip" "fbip"] @keyword.storage.modifier)

"return" @keyword.control.return

; Operators

[
  "!"
  "~"
  "="
  ":="
  (idop)
  (op)
  (qidop)
] @operator

(modulepath) @module

; Variables

(pattern
  (identifier
    (varid) @variable))

(paramid
  (identifier
    (varid) @variable.parameter))

(pparameter
  (pattern
    (identifier
      (varid) @variable.parameter)))

(pparameter
  (qimplicit) @variable.parameter)

(puredecl
  (binder
    (qidentifier) @constant))

; Named arguments
(argument
  [(identifier) (qimplicit)] @variable.parameter
  "="
  (expr))

; Types

(typecon
  [(varid) (qvarid)] @type)

(tbinder
  (varid) @type)

(typeid
  (varid) @type)

(typedecl
  "effect"
  (varid) @type)

; Function definitions

(fundecl
  (identifier) @function)

(puredecl
  (qidentifier) @function)

(externdecl
  (qidentifier) @function)

; Effect definitions/usages

(opclause
  (qidentifier) @function)

(operation
  (identifier) @function)


; Function calls

(opexpr
  (atom
    (name) @function.call)
  .
  [
    call: "(" (arguments)? ")"
    trailing_lambda: [(block) (fnexpr)]
  ])

(opexpr
  (atom)
  (name) @function.call)

(ntlexpr
  (atom
    (name) @function.call)
  .
  ("(" (arguments)? ")"))

(ntlexpr
  (atom)
  (name) @function.call)

[(conid) (qconid)] @constructor

[
  "initially"
  "finally"
] @function.builtin

; Qualified binder names
(pattern
  (qvarid) @variable)
