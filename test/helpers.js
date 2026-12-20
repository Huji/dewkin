'use strict';

// Make date handling deterministic regardless of the machine's timezone
process.env.TZ = 'UTC';

var fs = require( 'fs' ),
	path = require( 'path' );

/**
 * Minimal jQuery stand-in: just what main.js needs at load time and in the tested code.
 *
 * @return {Function}
 */
function makeJQueryStub() {
	/**
	 *
	 */
	var $ = function () {
		return { /**
											 *
											 */
			ready: function () {} };
	};
	/**
	 * @param target
	 */
	$.extend = function ( target ) {
		var i, key;
		for ( i = 1; i < arguments.length; i++ ) {
			for ( key in arguments[ i ] ) {
				target[ key ] = arguments[ i ][ key ];
			}
		}
		return target;
	};
	/**
	 * @param obj
	 * @param fn
	 */
	$.each = function ( obj, fn ) {
		Object.keys( obj ).forEach( function ( key ) {
			fn.call( obj[ key ], key, obj[ key ] );
		} );
	};
	/**
	 *
	 */
	$.Deferred = function () {
		var resolve, reject,
			promise = new Promise( function ( res, rej ) {
				resolve = res;
				reject = rej;
			} ),
			deferred = {
				resolve: resolve,
				reject: reject,
				/**
				 *
				 */
				promise: function () {
					return promise;
				}
			};
		return deferred;
	};
	return $;
}

global.window = {};
global.document = {};
global.$ = makeJQueryStub();

/**
 * The internals of main.js, exposed for testing.
 *
 * @type {Object}
 */
module.exports = require( path.join( __dirname, '..', 'main.js' ) );

/**
 * Read one of the shipped i18n files.
 *
 * @param {string} lang Language code
 * @return {Object} Parsed messages
 */
module.exports.readI18n = function ( lang ) {
	return JSON.parse( fs.readFileSync(
		path.join( __dirname, '..', 'i18n', lang + '.json' ), 'utf8'
	) );
};
