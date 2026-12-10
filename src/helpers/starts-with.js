'use strict'

module.exports = (str, prefix) => typeof str === 'string' && typeof prefix === 'string' && str.startsWith(prefix)
