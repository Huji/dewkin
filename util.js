/**
 * DEep WiKi INspector (DEWKIN)
 * Copyright (C) 2013-2026 Ricordisamoa, Huji and contributors
 *
 * https://meta.wikimedia.org/wiki/User:Ricordisamoa
 * https://meta.wikimedia.org/wiki/User:Huji
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */
( function () {
'use strict';

var dk = window.dewkin = window.dewkin || {};

var util = {

	/**
	 * Get the display name of a namespace of the inspected wiki.
	 *
	 * The name is wrapped in Unicode bidirectional isolates: wikis whose language is written
	 * right to left have namespace names that would otherwise reorder the numbers and
	 * percentages next to them in the (left to right) labels of the charts. SVG text cannot
	 * contain a <bdi> element, so the isolate characters that <bdi> stands for are used.
	 *
	 * @param {{id: number, name: string}} ns Namespace from the site info
	 * @param {string} main Localized label of the main namespace, whose name is empty
	 * @return {string} Plain text
	 */
	namespaceName: function ( ns, main ) {
		var name = ns.id === 0 ? main : ns.name;
		return '\u2068' + name.replace( /_/g, ' ' ).trim() + '\u2069';
	},

	/**
	 * Build the URL of a page, encoding characters such as ?, # and % that would otherwise
	 * end or change the path. Slashes and colons stay readable, as they are in wiki URLs.
	 *
	 * @param {string} wikipath Base address of pages, ending in "/wiki/"
	 * @param {string} title Full page title
	 * @return {string} Unescaped URL: escape it with escapeHtml before putting it in HTML
	 */
	pageUrl: function ( wikipath, title ) {
		return wikipath + encodeURIComponent( title.replace( / /g, '_' ) )
			.replace( /%2F/g, '/' ).replace( /%3A/g, ':' );
	},

	/**
	 * Escape a string for safe use in HTML text or double-quoted attribute values.
	 *
	 * @param {Mixed} str
	 * @return {string}
	 */
	escapeHtml: function ( str ) {
		return String( str ).replace( /[&<>"']/g, function ( c ) {
			return {
				'&': '&amp;',
				'<': '&lt;',
				'>': '&gt;',
				'"': '&quot;',
				'\'': '&#39;'
			}[ c ];
		} );
	},

	/**
	 * Get the month code from a date.
	 *
	 * @param {Date} date
	 * @return {string} The month code in the form yyyy/mm
	 */
	yearMonth: function ( date ) {
		var month = ( date.getUTCMonth() + 1 ).toString();
		if ( month.length === 1 ) {
			month = '0' + month;
		}
		return date.getUTCFullYear() + '/' + month;
	},

	/**
	 * Set of HEX colors by MediaWiki namespace number from Soxred93's Edit Counter
	 * Copyright (C) 2010 Soxred93
	 * Released under the terms of the GNU General Public License
	 * source code: <https://github.com/x-tools/xtools>
	 */
	namespaceColors: {
		0: 'FF5555',
		1: '55FF55',
		2: 'FFFF55',
		3: 'FF55FF',
		4: '5555FF',
		5: '55FFFF',
		6: 'C00000',
		7: '0000C0',
		8: '008800',
		9: '00C0C0',
		10: 'FFAFAF',
		11: '808080',
		12: '00C000',
		13: '404040',
		14: 'C0C000',
		15: 'C000C0',
		100: '75A3D1',
		101: 'A679D2',
		102: '660000',
		103: '000066',
		104: 'FAFFAF',
		105: '408345',
		106: '5c8d20',
		107: 'e1711d',
		108: '94ef2b',
		109: '756a4a',
		110: '6f1dab',
		111: '301e30',
		112: '5c9d96',
		113: 'a8cd8c',
		114: 'f2b3f1',
		115: '9b5828',
		120: 'FF99FF',
		121: 'CCFFFF',
		122: 'CCFF00',
		123: 'CCFFCC',
		200: '33FF00',
		201: '669900',
		202: '666666',
		203: '999999',
		204: 'FFFFCC',
		205: 'FF00CC',
		206: 'FFFF00',
		207: 'FFCC00',
		208: 'FF0000',
		209: 'FF6600',
		446: '06DCFB',
		447: '892EE4',
		460: '99FF66',
		461: '99CC66',
		470: 'CCCC33',
		471: 'CCFF33',
		480: '6699FF',
		481: '66FFFF',
		710: 'FFCECE',
		711: 'FFC8F2',
		828: 'F7DE00',
		829: 'BABA21',
		866: 'FFFFFF',
		867: 'FFCCFF',
		1198: 'FF34B3',
		1199: '8B1C62'
	},
	/* end of Soxred93's code */

	/**
	 * Get the color code of a namespace, falling back to #CCC.
	 *
	 * @param {number} ns The namespace id
	 * @return {string} The color code
	 */
	colorFromNamespace: function ( ns ) {
		return '#' + ( this.namespaceColors[ ns ] || 'CCC' );
	},

	/**
	 * Map of programming language codes to names and colors,
	 * inspired by https://github.com/github/linguist/blob/master/lib/linguist/languages.yml
	 */
	programmingLanguages: {
		css: [ 'CSS', '563d7c' ],
		js:  [ 'JavaScript', 'f1e05a' ],
		lua: [ 'Lua', '000080' ],
		py:  [ 'Python', '3572A5' ]
	},

	/**
	 * Array of colors for map markers,
	 * subset of https://commons.wikimedia.org/wiki/Special:PrefixIndex/File:Location_dot
	 */
	markerColors: [ 'bisque', 'black', 'blue', 'coral', 'cyan', 'darkslategray', 'deeppink', 'green',
		'lightgrey', 'lime', 'magenta', 'orange', 'purple', 'red', 'teal', 'yellow' ],

	/**
	 * Set of arbitrary HTML colors by MediaWiki user group
	 */
	groupsColors: {
		autopatrolled:    'dodgerblue',
		rollbacker:       'darkolivegreen',
		filemover:        'orange',
		translationadmin: 'orangered',
		sysop:            'darkred',
		bureaucrat:       'darkviolet',
		checkuser:        'darkslategray',
		oversight:        'navy',
		steward:          'black'
	},

	/**
	 * Get an array of month codes between two months (included).
	 *
	 * @param {string} from Month code in the form yyyy/mm
	 * @return {string[]} Array of month codes in the form yyyy/mm
	 */
	allMonths: function ( from ) {
		var fromSplit, fromYear, fromMonth, months, toYear, toMonth,
			year, actualToYear, month, m;
		fromSplit = from.split( '/' );
		fromYear = parseInt( fromSplit[ 0 ] );
		fromMonth = parseInt( fromSplit[ 1 ] ) - 1;
		months = [];
		toYear = new Date().getUTCFullYear();
		toMonth = new Date().getUTCMonth();
		for ( year = fromYear; year <= toYear; year++ ) {
			actualToYear = ( year === toYear ? toMonth : 11 );
			for ( month = ( year === fromYear ? fromMonth : 0 ); month <= actualToYear; month++ ) {
				m = ( month + 1 ).toString();
				months.push( year + '/' + ( m.length === 1 ? '0' : '' ) + m );
			}
		}
		return months;
	}

};

dk.util = util;

} )();
