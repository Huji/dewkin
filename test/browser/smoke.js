'use strict';

/*
 * Browser smoke test: loads the real page in headless Chromium against mocked API
 * responses. Nothing leaves the machine: the CDN libraries come from node_modules, the
 * MediaWiki APIs and map tiles are mocked, and any other request fails the test.
 *
 * Run with `npm run smoke`. Set PW_CHANNEL=chrome to use an installed Chrome instead of
 * the browser downloaded by `npx playwright install chromium`.
 */

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	http = require( 'http' ),
	fs = require( 'fs' ),
	path = require( 'path' ),
	chromium = require( 'playwright' ).chromium,
	root = path.join( __dirname, '..', '..' ),
	types = {
		'.html': 'text/html',
		'.js': 'application/javascript',
		'.css': 'text/css',
		'.json': 'application/json'
	},
	// CDN library -> [npm package, directories of the package to look in]
	libs = {
		jquery: [ 'jquery', [ 'dist' ] ],
		'twitter-bootstrap': [ 'bootstrap', [ 'dist' ] ],
		'bootstrap-icons': [ 'bootstrap-icons', [ '' ] ],
		d3: [ 'd3', [ '', 'dist' ] ],
		leaflet: [ 'leaflet', [ 'dist' ] ]
	},
	namespaces = {
		'-1': { id: -1, name: 'Special' },
		0: { id: 0, name: '' },
		1: { id: 1, name: 'بحث' },
		2: { id: 2, name: 'کاربر' },
		828: { id: 828, name: 'پودمان' }
	},
	titles = [ 'Alpha', 'Talk:Alpha', 'User:Alice/common.js', 'Module:Foo', 'Beta?' ],
	// 30 edits on consecutive days, so that there is a streak
	contribs = Array.from( { length: 30 }, function ( v, i ) {
		var title = titles[ i % titles.length ];
		return {
			revid: 100 + i,
			title: title,
			ns: [ 0, 1, 2, 828, 0 ][ i % 5 ],
			timestamp: new Date( Date.UTC( 2024, 2, 1 + i, 8 + ( i % 12 ) ) ).toISOString(),
			comment: i % 3 ? 'edit summary' : '',
			sizediff: i - 10,
			tags: i % 2 ? [ 'mobile edit' ] : []
		};
	} ),
	png = Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64' );

/**
 * Get the file of an installed npm package that stands for a library requested from the CDN.
 *
 * @param {string} pathname Path of the CDN request
 * @return {string|null} File path, or null if the request is not for a known library
 */
function cdnFile( pathname ) {
	var m = pathname.match( /^\/cdnjs\/ajax\/libs\/([^/]+)\/([^/]+)\/(.+)$/ ),
		lib = m && libs[ m[ 1 ] ],
		installed,
		file;
	if ( !lib ) {
		return null;
	}
	installed = JSON.parse( fs.readFileSync(
		path.join( root, 'node_modules', lib[ 0 ], 'package.json' ), 'utf8'
	) ).version;
	assert.equal(
		installed,
		m[ 2 ],
		'devDependency ' + lib[ 0 ] + ' must match the version loaded by index.html'
	);
	file = m[ 3 ];
	return lib[ 1 ].map( function ( dir ) {
		return path.join( root, 'node_modules', lib[ 0 ], dir, file );
	} ).find( fs.existsSync );
}

/**
 * Answer a MediaWiki API request.
 *
 * @param {URLSearchParams} q Query parameters
 * @param {Object} options What to break
 * @return {Object|null} Response body, or null for an HTTP error
 */
function api( q, options ) {
	if ( options.fail && q.get( 'meta' ) === 'siteinfo' ) {
		return null;
	}
	if ( q.get( 'action' ) === 'sitematrix' ) {
		return { sitematrix: { count: 1, 0: {
			site: [ { dbname: 'testwiki', url: 'https://test.example.org' } ]
		} } };
	}
	if ( q.get( 'meta' ) === 'siteinfo' ) {
		return { query: { namespaces: Object.assign( {}, namespaces ) } };
	}
	if ( q.get( 'meta' ) === 'allmessages' ) {
		return { query: { allmessages: q.get( 'ammessages' ).split( '|' ).map( function ( name ) {
			return { name: name, content: name };
		} ) } };
	}
	if ( /^usercontribs/.test( q.get( 'list' ) || '' ) ) {
		return { query: {
			usercontribs: options.missing ? [] : contribs,
			users: [ options.missing ?
				{ name: 'Alice', missing: true } :
				{ name: 'Alice', registration: '2020-01-01T00:00:00Z', editcount: 40 } ]
		} };
	}
	if ( q.get( 'list' ) === 'allimages' ) {
		return { query: { allimages: [ { name: 'File_A.png' } ] } };
	}
	if ( q.get( 'prop' ) === 'coordinates' ) {
		return { query: { pages: [ { title: 'Alpha', coordinates: [ { lat: 48.85, lon: 2.35 } ] } ] } };
	}
	return { query: { logevents: [], allusers: [], globalallusers: [] } };
}

/**
 * Serve the repository over HTTP, falling back to index.html like the permalinks need.
 *
 * @return {Promise<http.Server>}
 */
function serve() {
	var server = http.createServer( function ( req, res ) {
		var file = path.join( root, decodeURIComponent( new URL( req.url, 'http://x' ).pathname ) );
		if (
			!file.startsWith( root + path.sep ) ||
			!fs.existsSync( file ) ||
			fs.statSync( file ).isDirectory()
		) {
			file = path.join( root, 'index.html' );
		}
		res.writeHead( 200, { 'Content-Type': types[ path.extname( file ) ] || 'application/octet-stream' } );
		fs.createReadStream( file ).pipe( res );
	} );
	return new Promise( function ( resolve ) {
		server.listen( 0, '127.0.0.1', function () {
			resolve( server );
		} );
	} );
}

/**
 * Open the permalink of a user in a fresh page with the network mocked.
 *
 * @param {Object} env Browser and server
 * @param {Object} options Passed to api()
 * @return {Promise<{page: Object, problems: string[]}>}
 */
async function open( env, options ) {
	var context = await env.browser.newContext( { locale: 'en-US' } ),
		page = await context.newPage(),
		problems = [];
	page.on( 'pageerror', function ( e ) {
		problems.push( 'page error: ' + e.message );
	} );
	await page.route( '**/*', function ( route ) {
		var url = new URL( route.request().url() ),
			file;
		if ( url.hostname === '127.0.0.1' ) {
			return route.continue();
		}
		if ( url.hostname === 'tools-static.wmflabs.org' && ( file = cdnFile( url.pathname ) ) ) {
			return route.fulfill( { path: file } );
		}
		if ( url.pathname === '/w/api.php' && /^(meta\.wikimedia\.org|test\.example\.org)$/.test( url.hostname ) ) {
			const body = api( url.searchParams, options );
			return body ?
				route.fulfill( { json: body, headers: { 'Access-Control-Allow-Origin': '*' } } ) :
				route.fulfill( { status: 500, body: 'error', headers: { 'Access-Control-Allow-Origin': '*' } } );
		}
		if ( /(^|\.)tile\.openstreetmap\.org$|^commons\.wikimedia\.org$/.test( url.hostname ) ) {
			return route.fulfill( { body: png, contentType: 'image/png' } );
		}
		problems.push( 'unexpected request: ' + url.href );
		return route.abort();
	} );
	await page.goto( env.base + '/Alice@testwiki' );
	return { page: page, problems: problems };
}

test( 'the page loads a user and shows the results', async function ( t ) {
	var env = {},
		opened, page, text;
	env.server = await serve();
	env.base = 'http://127.0.0.1:' + env.server.address().port;
	env.browser = await chromium.launch( { channel: process.env.PW_CHANNEL || undefined } );
	t.after( async function () {
		await env.browser.close();
		env.server.close();
	} );

	await t.test( 'happy path', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.waitForFunction( function () {
			return document.querySelector( '#general' ).textContent.indexOf( 'Total edits' ) !== -1;
		} );

		text = await page.locator( '.nav-tabs .nav-link' ).allInnerTexts();
		assert.ok( text.length >= 6 );
		text.forEach( function ( label ) {
			assert.ok( label.trim() !== '' && label.indexOf( '\u29FC' ) === -1, 'unlabelled tab: ' + label );
		} );

		text = await page.locator( '#general' ).innerText();
		assert.match( text, /Registration date/ );
		assert.match( text, /Longest streak/ );
		assert.match( text, /Live edits\s+30/ );
		assert.match( text, /Deleted edits\s+10/ );
		assert.match( text, /Total edits\s+40/ );
		assert.match( text, /JS file edits\s+6/ );
		assert.match( text, /CSS file edits\s+0/ );
		assert.doesNotMatch( text, /Executed in/ );
		assert.deepEqual( await page.locator( '#general .card-header' ).allInnerTexts(), [ 'Account', 'Contributions', 'Activity' ] );
		assert.match( await page.locator( '#overview' ).innerText(), /Click a slice to list the most edited pages/ );
		assert.match( text, /UTC/ );

		assert.ok( await page.locator( '#ns-chart svg path' ).count() > 0, 'namespace chart' );
		// Names of the wiki (here Persian) are isolated from the numbers next to them
		text = await page.locator( '#ns-chart .leg text' ).allTextContents();
		assert.ok( text.some( function ( label ) {
			return label.indexOf( '\u2068بحث\u2069' ) === 0;
		} ), 'isolated local name in the legend: ' + text.join( ' | ' ) );
		assert.ok( await page.locator( '#month-chart svg rect.bar' ).count() > 0, 'month chart' );
		await page.click( 'a[href="#punchcard"]' );
		await page.waitForFunction( function () {
			return document.querySelectorAll( '#punchcard-chart circle' ).length === 168;
		} );

		await page.locator( '#ns-chart .arc path' ).first().dispatchEvent( 'mouseover' );
		assert.equal( await page.locator( '#ns-chart .leg text[font-weight="bold"]' ).count(), 1 );
		await page.locator( '#ns-chart .arc path' ).first().dispatchEvent( 'mouseout' );
		assert.equal( await page.locator( '#ns-chart .leg text[font-weight="bold"]' ).count(), 0 );

		assert.equal( await page.locator( '#status-text' ).innerText(), '' );
		assert.equal( await page.locator( '#cancel-load' ).isHidden(), true );
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'clicking a slice lists the top edited pages of the namespace', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.waitForSelector( '#ns-chart .arc path' );
		await page.locator( '#ns-chart .arc path' ).first().dispatchEvent( 'click' );
		await page.waitForSelector( '#top-edited li a' );
		assert.equal( await page.locator( '#ns-chart .leg text[font-weight="bold"]' ).count(), 1 );
		assert.match( await page.locator( '#top-edited a' ).first().getAttribute( 'href' ), /\/wiki\/Alpha|\/wiki\/Beta%3F/ );
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'chart tooltips follow the mouse and the keyboard', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.waitForSelector( '#month-chart rect.bar', { state: 'attached' } );
		await page.click( 'a[href="#punchcard"]' );
		await page.waitForSelector( '#punchcard-chart circle', { state: 'attached' } );

		await page.locator( '#punchcard-chart circle' ).nth( 100 ).dispatchEvent( 'mouseover' );
		await page.waitForSelector( '.svg-tip:visible' );
		await page.locator( '#punchcard-chart circle' ).nth( 100 ).dispatchEvent( 'mouseout' );
		assert.equal( await page.locator( '.svg-tip:visible' ).count(), 0 );

		await page.click( 'a[href="#timeline"]' );
		await page.focus( '#month-chart rect.bar' );
		assert.match( await page.locator( '.svg-tip:visible' ).innerText(), /: \d+$/ );
		await page.keyboard.press( 'ArrowRight' );
		assert.equal( await page.evaluate( function () {
			return document.activeElement.getAttribute( 'tabindex' );
		} ), '0' );
		assert.equal( await page.locator( '#month-chart rect.bar[tabindex="0"]' ).count(), 1 );
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'the map tab shows a marker for a page with coordinates', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.waitForSelector( '#general', { state: 'attached' } );
		await page.waitForFunction( function () {
			return document.querySelector( '#general' ).textContent.indexOf( 'Total edits' ) !== -1;
		} );
		await page.click( 'a[href="#map"]' );
		await page.waitForSelector( '#map-container .leaflet-marker-icon', { state: 'attached' } );
		assert.equal( await page.locator( '#map-container .leaflet-marker-icon' ).count(), 1 );
		await page.waitForSelector( '#map-container img.leaflet-tile', { state: 'attached' } );
		assert.equal(
			await page.locator( 'img.leaflet-tile' ).first().getAttribute( 'referrerpolicy' ),
			'strict-origin-when-cross-origin'
		);
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'the edit summary tab lists the most common summaries', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.waitForSelector( '#edit-summary li', { state: 'attached' } );
		await page.click( 'a[href="#edit-summary"]' );
		assert.equal( await page.locator( '#edit-summary li' ).first().innerText(), '20 - edit summary' );
		assert.doesNotMatch( await page.locator( '#edit-summary' ).innerText(), /This tab shows/ );
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'the punch card date range limits the edits shown and can be reset', async function () {
		opened = await open( env, {} );
		page = opened.page;
		await page.click( 'a[href="#punchcard"]' );
		await page.waitForSelector( '#punchcard-chart circle', { state: 'attached' } );
		assert.equal( await page.inputValue( '#punchcard-from' ), '2024-03-01' );
		await page.fill( '#punchcard-from', '2024-03-30' );
		await page.waitForTimeout( 400 );
		assert.ok( await page.locator( '#punchcard-chart circle' ).evaluateAll( function ( els ) {
			return els.filter( function ( el ) {
				return +el.getAttribute( 'r' ) > 0;
			} ).length;
		} ) < 10 );
		await page.click( '#punchcard-reset' );
		assert.equal( await page.inputValue( '#punchcard-from' ), '2024-03-01' );
		assert.deepEqual( opened.problems, [] );
		await page.context().close();
	} );

	await t.test( 'a failing API shows the failure message and no Cancel button', async function () {
		opened = await open( env, { fail: true } );
		page = opened.page;
		await page.waitForFunction( function () {
			return /Loading failed/.test( document.querySelector( '#status-text' ).textContent );
		} );
		assert.equal( await page.locator( '#cancel-load' ).isHidden(), true );
		await page.context().close();
	} );

	await t.test( 'an unknown user is reported', async function () {
		opened = await open( env, { missing: true } );
		page = opened.page;
		await page.waitForFunction( function () {
			return /not found/.test( document.querySelector( '#status-text' ).textContent );
		} );
		assert.equal( await page.locator( '#cancel-load' ).isHidden(), true );
		await page.context().close();
	} );
} );
