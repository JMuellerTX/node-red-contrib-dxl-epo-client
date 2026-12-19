/* jshint mocha: true */
'use strict'

var should = require('should')
var applyTagModule = require('../nodes/dxl-epo-system-apply-tag')
var clearTagModule = require('../nodes/dxl-epo-system-clear-tag')
var findModule = require('../nodes/dxl-epo-system-find')
var threatCreateModule = require('../nodes/dxl-epo-threat-event-create')
var threatInModule = require('../nodes/dxl-epo-threat-event-in')

function createMockRed (clientNode) {
  var types = {}
  return {
    nodes: {
      registerType: function (name, ctor) {
        types[name] = ctor
      },
      createNode: function (node, config) {
        var listeners = {}
        node.id = config.id || 'test-node'
        node.errors = []
        node.sent = []
        node.on = function (event, fn) {
          listeners[event] = listeners[event] || []
          listeners[event].push(fn)
        }
        node.emit = function (event) {
          var args = Array.prototype.slice.call(arguments, 1)
          var list = listeners[event] || []
          list.forEach(function (fn) {
            fn.apply(node, args)
          })
        }
        node.status = function () {}
        node.error = function (err, msg) {
          node.errors.push({error: err, msg: msg})
        }
        node.send = function (msg) {
          node.sent.push(msg)
        }
      },
      getNode: function () {
        return clientNode
      }
    },
    getType: function (name) {
      return types[name]
    }
  }
}

function createMockClient (connected) {
  var callbacks = {}
  return {
    connected: connected,
    dxlClient: {
      asyncRequest: function () {
        throw new Error('should not be called')
      }
    },
    callbacks: callbacks,
    registerUserNode: function () {},
    unregisterUserNode: function (node, done) {
      if (done) {
        done()
      }
    },
    addEventCallback: function (topic, cb) {
      callbacks[topic] = callbacks[topic] || []
      callbacks[topic].push(cb)
    },
    removeEventCallback: function (topic, cb) {
      if (!callbacks[topic]) {
        return
      }
      var idx = callbacks[topic].indexOf(cb)
      if (idx !== -1) {
        callbacks[topic].splice(idx, 1)
      }
    }
  }
}

describe('dxl-epo nodes (offline)', function () {
  it('threat-event-in removes callback on close and handles bad JSON', function () {
    var client = createMockClient(true)
    var RED = createMockRed(client)
    threatInModule(RED)
    var Ctor = RED.getType('dxl-epo-threat-event in')
    var node = new Ctor({client: 'c1', payloadType: 'obj'})
    var topic = '/mcafee/event/epo/threat/response'
    client.callbacks[topic].length.should.equal(1)

    client.callbacks[topic][0]({payload: Buffer.from('{bad json')})
    node.errors.length.should.equal(1)
    node.sent.length.should.equal(0)

    client.callbacks[topic][0]({payload: Buffer.from('{"ok":true}')})
    node.sent.length.should.equal(1)
    node.sent[0].payload.should.eql({ok: true})

    var doneCalled = false
    node.emit('close', function () { doneCalled = true })
    doneCalled.should.be.true()
    client.callbacks[topic].length.should.equal(0)
  })

  it('system-apply-tag rejects empty array and attaches msg on error', function () {
    var client = createMockClient(true)
    var RED = createMockRed(client)
    applyTagModule(RED)
    var Ctor = RED.getType('dxl-epo-system-apply-tag')
    var node = new Ctor({client: 'c1', tagName: 'tag1'})
    var msg = {names: []}
    node.emit('input', msg)
    node.errors.length.should.equal(1)
    should(node.errors[0].msg).equal(msg)
  })

  it('system-clear-tag handles disconnected client and non-function join', function () {
    var client = createMockClient(false)
    var RED = createMockRed(client)
    clearTagModule(RED)
    var Ctor = RED.getType('dxl-epo-system-clear-tag')
    var node = new Ctor({client: 'c1', tagName: 'tag1'})
    var msg = {names: {join: 'not-a-function'}}
    node.emit('input', msg)
    node.errors.length.should.equal(1)
    node.errors[0].error.should.match(/not connected/)
    should(node.errors[0].msg).equal(msg)
  })

  it('system-find rejects invalid searchNameOnly value', function () {
    var client = createMockClient(true)
    var RED = createMockRed(client)
    findModule(RED)
    var Ctor = RED.getType('dxl-epo-system-find')
    var node = new Ctor({client: 'c1'})
    var msg = {searchText: 'host1', searchNameOnly: 'bogus'}
    node.emit('input', msg)
    node.errors.length.should.equal(1)
    node.errors[0].error.should.match(/searchNameOnly/)
    should(node.errors[0].msg).equal(msg)
  })

  it('threat-event-create handles circular JSON and missing event', function () {
    var client = createMockClient(true)
    var RED = createMockRed(client)
    threatCreateModule(RED)
    var Ctor = RED.getType('dxl-epo-threat-event-create')
    var node = new Ctor({client: 'c1'})
    var missingMsg = {}
    node.emit('input', missingMsg)
    node.errors.length.should.equal(1)
    should(node.errors[0].msg).equal(missingMsg)

    var circular = {}
    circular.self = circular
    var circMsg = {event: circular}
    node.emit('input', circMsg)
    node.errors.length.should.equal(2)
    node.errors[1].error.should.match(/Error serializing event/)
    should(node.errors[1].msg).equal(circMsg)
  })
})
