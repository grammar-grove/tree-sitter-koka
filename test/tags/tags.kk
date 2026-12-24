module zoo
//     ^ definition.module

type animal {
//   ^ definition.type
  Dog(age : int)
//^ definition.constructor
}

struct cage(size : int)
//     ^ definition.class

effect feed {
//     ^ definition.interface
  ctl food() : int
//    ^ definition.method
}

alias count = int
//    ^ definition.type

val limit = 3
//  ^ definition.constant

extern twice(x : int) : int
//     ^ definition.function
  c "twice"

fun main()
//  ^ definition.function
  println(limit)
