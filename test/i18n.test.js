'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	fs = require( 'fs' ),
	path = require( 'path' ),
	readI18n = require( './helpers.js' ).readI18n,
	languages = fs.readdirSync( path.join( __dirname, '..', 'i18n' ) )
		.filter( function ( file ) {
			return /\.json$/.test( file );
		} )
		.map( function ( file ) {
			return file.replace( /\.json$/, '' );
		} );

/**
 * Get the sorted distinct $n parameters used by a message.
 *
 * @param {string} message
 * @return {string[]}
 */
function unique( message ) {
	var found = ( message || '' ).match( /\$\d/g ) || [];
	return found.filter( function ( p, i ) {
		return found.indexOf( p ) === i;
	} ).sort();
}

test( 'every language only has messages that exist in English', function () {
	var en = readI18n( 'en' );
	languages.forEach( function ( lang ) {
		var extra = Object.keys( readI18n( lang ) ).filter( function ( key ) {
			return key !== '@metadata' && !( key in en );
		} );
		assert.deepEqual( extra, [], lang + ' has messages that English does not' );
	} );
} );

test( 'every language keeps the parameters of the English messages', function () {
	var en = readI18n( 'en' );
	languages.filter( function ( lang ) {
		return lang !== 'en' && lang !== 'qqq';
	} ).forEach( function ( lang ) {
		var messages = readI18n( lang );
		Object.keys( messages ).filter( function ( key ) {
			return key !== '@metadata';
		} ).forEach( function ( key ) {
			// Compare the sets of parameters; a message may use one more than once
			var wanted = unique( en[ key ] ),
				got = unique( messages[ key ] );
			assert.deepEqual( got, wanted, lang + ': ' + key );
		} );
	} );
} );
