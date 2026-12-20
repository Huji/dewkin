'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	app = require( './helpers.js' ),
	Localizer = app.Localizer;

/**
 * Create a localizer with the given messages.
 *
 * @param {Object} messages
 * @return {Localizer}
 */
function make( messages ) {
	var localizer = new Localizer( 'en', null );
	localizer.messages = messages;
	return localizer;
}

/**
 * Replace $.ajax with a fake serving JSON files from memory.
 *
 * @param {Object} files Map of URL to parsed content; other URLs fail with a 404
 * @return {string[]} Requested URLs, as they arrive
 */
function fakeFiles( files ) {
	var requested = [];
	/**
	 * @param options
	 */
	global.$.ajax = function ( options ) {
		requested.push( options.url );
		return files[ options.url ] ?
			Promise.resolve( files[ options.url ] ) :
			Promise.reject( { status: 404 } );
	};
	return requested;
}

test( 'parseMsg substitutes parameters and leaves missing ones', function () {
	var l = make( {} );
	assert.equal( l.parseMsg( 'a $1 b $2', 'x', 'y' ), 'a x b y' );
	assert.equal( l.parseMsg( 'a $1 b $2', 'x' ), 'a x b $2' );
	assert.equal( l.parseMsg( 'cost: $10', 'x' ), 'cost: $10' );
} );

test( 'parseMsg resolves PLURAL', function () {
	var l = make( {} );
	assert.equal( l.parseMsg( '$1 {{PLURAL:$1|page|pages}}', 1 ), '1 page' );
	assert.equal( l.parseMsg( '$1 {{PLURAL:$1|page|pages}}', 2 ), '2 pages' );
	assert.equal( l.parseMsg( '$1 {{PLURAL:$1|page}}', 5 ), '5 page' );
} );

test( 'i18n returns a placeholder instead of throwing for unknown messages', function () {
	assert.equal( make( {} ).i18n( 'nope' ), '\u29FCnope\u29FD' );
	assert.equal( make( { hello: 'Hi $1' } ).i18n( 'hello', 'you' ), 'Hi you' );
} );

test( 'listToText joins with the localized separators', function () {
	var l = make( { 'comma-separator': ', ', 'word-separator': ' ', and: 'and' } );
	assert.equal( l.listToText( [] ), '' );
	assert.equal( l.listToText( [ 'a' ] ), 'a' );
	assert.equal( l.listToText( [ 'a', 'b' ] ), 'a and b' );
	assert.equal( l.listToText( [ 'a', 'b', 'c' ] ), 'a, b, and c' );
} );

test( 'percent formats a count with its share', function () {
	var l = make( { 'word-separator': ' ', parentheses: '($1)', percent: '$1%' } );
	assert.equal( l.percent( 1, 3 ), '1 (33.33%)' );
	assert.equal( l.percent( 1, 4, 0, 'one' ), 'one (25%)' );
} );

test( 'dateDiff describes the difference between two dates', function () {
	var l = make( {
		'comma-separator': ', ', 'word-separator': ' ', and: 'and', ago: '$1 ago',
		'just-now': 'just now', days: '$1d', hours: '$1h', minutes: '$1m', seconds: '$1s'
	} ),
		from = new Date( Date.UTC( 2020, 0, 1, 0, 0, 0 ) );
	assert.equal( l.dateDiff( from, new Date( Date.UTC( 2020, 0, 3, 5, 0, 0 ) ) ), '2d and 5h' );
	assert.equal( l.dateDiff( from, new Date( Date.UTC( 2020, 0, 3, 5, 0, 0 ) ), null, true ), '2d and 5h ago' );
	assert.equal( l.dateDiff( from, from ), 'just now' );
} );

test( 'groupColor colors known groups and escapes names', function () {
	var l = make( { 'group-sysop-member': 'admin <b>' } );
	assert.equal(
		l.groupColor( 'sysop' ),
		'<span style="background-color:darkred;color:white">admin &lt;b&gt;</span>'
	);
	assert.equal( l.groupColor( 'unknown<>' ), 'unknown&lt;&gt;' );
} );

test( 'custom messages fall back to English for missing keys', async function () {
	var l = new Localizer( 'de-AT', null );
	fakeFiles( {
		'i18n/de.json': { a: 'de a' },
		'i18n/en.json': { a: 'en a', b: 'en b' }
	} );
	await l.loadCustomMessages( 'de-AT' );
	assert.equal( l.messages.a, 'de a' );
	assert.equal( l.messages.b, 'en b' );
} );

test( 'custom messages fall back to English when the language is not shipped', async function () {
	var l = new Localizer( 'xx', null ),
		requested = fakeFiles( { 'i18n/en.json': { a: 'en a' } } );
	await l.loadCustomMessages( 'xx' );
	assert.deepEqual( requested, [ 'i18n/xx.json', 'i18n/en.json' ] );
	assert.equal( l.messages.a, 'en a' );
} );

test( 'a regional language code requests the base language file', async function () {
	var l = new Localizer( 'en-US', null ),
		requested = fakeFiles( { 'i18n/en.json': { a: 'en a' } } );
	await l.loadCustomMessages( 'en-US' );
	assert.deepEqual( requested, [ 'i18n/en.json' ] );
} );

test( 'wiki messages take precedence over the shipped ones', async function () {
	var l = new Localizer( 'en', null );
	l.messages = { a: 'from wiki' };
	fakeFiles( { 'i18n/en.json': { a: 'shipped', b: 'shipped b' } } );
	await l.loadCustomMessages( 'en' );
	assert.equal( l.messages.a, 'from wiki' );
	assert.equal( l.messages.b, 'shipped b' );
} );

test( 'i18nHtml escapes the message but not its parameters', function () {
	var l = make( { wrap: '<b>$1</b> & "$2"' } );
	assert.equal( l.i18nHtml( 'wrap', '<i>x</i>', 3 ), '&lt;b&gt;<i>x</i>&lt;/b&gt; &amp; &quot;3&quot;' );
	assert.equal( l.i18nHtml( 'nope' ), '\u29FCnope\u29FD' );
} );

test( 'i18nHtml still resolves PLURAL', function () {
	var l = make( { days: '$1 {{PLURAL:$1|day|days}}' } );
	assert.equal( l.i18nHtml( 'days', 2 ), '2 days' );
} );

test( 'listToHtml escapes the separators but not the items', function () {
	var l = make( { 'comma-separator': '<,> ', 'word-separator': ' ', and: '&' } );
	assert.equal( l.listToHtml( [ '<b>a</b>', 'b', 'c' ] ), '<b>a</b>&lt;,&gt; b&lt;,&gt; &amp; c' );
	assert.equal( l.listToHtml( [ '<b>a</b>', 'b' ] ), '<b>a</b> &amp; b' );
} );

test( 'formatDate shows UTC, not GMT or the local time zone', function () {
	var text = new Localizer( 'en-US', null ).formatDate( '2024-12-03T23:30:00Z' );
	assert.match( text, /^Dec 3, 2024,? 23:30:00 UTC$/ );
} );

test( 'formatDate follows the language and survives a malformed language tag', function () {
	var timestamp = 1733268600000;
	assert.notEqual(
		new Localizer( 'de', null ).formatDate( timestamp ),
		new Localizer( 'en', null ).formatDate( timestamp )
	);
	assert.equal(
		new Localizer( 'en_US', null ).formatDate( timestamp ),
		new Localizer( 'en', null ).formatDate( timestamp )
	);
} );
