/**
 * @module DxlEpoThreatEventCreate
 * @description Implementation of the `dxl-epo-threat-event-create` node
 * @private
 */

'use strict'

var NodeUtils = require('@opendxl/node-red-contrib-dxl').NodeUtils
var Util = require('../lib/util')

var EPO_CREATE_THREAT_EVENT_COMMAND = 'DxlBrokerMgmt.createEpoThreatEvent'

module.exports = function (RED) {
  /**
   * @classdesc Node which invokes the ePO 'DxlBrokerMgmt.createEpoThreatEvent'
   * command.
   * @param {Object} nodeConfig - Configuration data which the node uses.
   * @param {String} nodeConfig.client - Id of the DXL client configuration node
   *   that this node should be associated with.
   * @param {(String|Object)} nodeConfig.event - Event to create.
   * @param {String} [nodeConfig.epoUniqueId] - The unique identifier used to
   *   specify the ePO server that this client will communicate with.
   * @param {String} [nodeConfig.returnType=obj] - Controls the data type for
   *   the remote command response payload, set as `msg.payload`. If
   *   returnType is 'bin', `msg.payload` is a raw binary Buffer. If returnType
   *   is 'txt', `msg.payload` is a String (decoded as UTF-8). If returnType is
   *   'obj', is an Object (decoded as a JSON document from the original
   *   payload). If an error occurs when attempting to convert the binary
   *   Buffer of the payload into the desired data type, the current flow is
   *   halted with an error.
   * @private
   * @constructor
   */
  function EpoThreatEventCreate (nodeConfig) {
    RED.nodes.createNode(this, nodeConfig)

    /**
     * Handle to the DXL client node used to make requests to the DXL fabric.
     * @type {Client}
     * @private
     */
    this._client = RED.nodes.getNode(nodeConfig.client)

    var node = this

    this.status({
      fill: 'red',
      shape: 'ring',
      text: 'node-red:common.status.disconnected'
    })

    if (node._client) {
      node._client.registerUserNode(this)
      this.on('input', function (msg) {
        var event = NodeUtils.extractProperty(msg, 'event')
        if (event) {
          var params = {}
          try {
            params.event =
              (typeof event === 'object') ? JSON.stringify(event) : event
          } catch (err) {
            node.error('Error serializing event: ' + err.message, msg)
            return
          }
          Util.runEpoCommand(node, msg, EPO_CREATE_THREAT_EVENT_COMMAND,
            this._client.dxlClient, nodeConfig, params)
        } else {
          node.error('event was not specified', msg)
        }
      })
      this.on('close', function (done) {
        node._client.unregisterUserNode(node, done)
      })
      if (this._client.connected) {
        this.status({
          fill: 'green',
          shape: 'dot',
          text: 'node-red:common.status.connected'
        })
      }
    } else {
      this.error('Missing client configuration')
    }
  }

  RED.nodes.registerType('dxl-epo-threat-event-create', EpoThreatEventCreate)
}
