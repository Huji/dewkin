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
var util = dk.util;

/**
 * Class to handle localization.
 *
 * @class
 *
 * @param {string} language Language code of the UI
 * @param {Object} dataGetter The DataGetter, to use the allmessages API
 */
function Localizer( language, dataGetter ) {
	this.language = language;
	this.fallback = 'en';
	this.dataGetter = dataGetter;
	this.messages = {};
}

/**
 * Get localized messages from the wiki and from the current instance of DEWKIN.
 *
 * @param {string[]} messages MediaWiki message keys
 * @return {JQuery.Promise<void>}
 */
Localizer.prototype.loadMessages = function ( messages ) {
	var self = this;
	return self.dataGetter.messages( self.language, messages )
		.then( function ( data ) {
			$.extend( self.messages, data );
			self.harvestMonthsAndWeekdays();
			return self.loadCustomMessages( self.language );
		} );
};

/**
 * Set some properties on the current instance as arrays of localized messages.
 *
 * @private
 */
Localizer.prototype.harvestMonthsAndWeekdays = function () {
	var self = this;
	[ 'months', 'weekdays', 'weekdaysShort' ].forEach( function ( key ) {
		self[ key ] = Localizer[ key ].map( function ( el ) {
			return self.messages[ el ];
		} );
	} );
};

/**
 * Get localized messages from the current instance of DEWKIN.
 *
 * Messages missing from the requested language, or all of them if its file does not exist,
 * fall back to English (the fallback is loaded last and never overrides existing messages).
 *
 * @private
 * @param {string} lang MediaWiki language code
 * @return {JQuery.Promise<void>}
 */
Localizer.prototype.loadCustomMessages = function ( lang ) {
	var self = this;
	// Only base-language files are shipped, so 'en-US' is requested as 'en'
	lang = lang.split( '-' )[ 0 ].toLowerCase();
	// Always revalidate: browsers may otherwise serve a stale file for days after an update
	return $.ajax( {
		url: 'i18n/' + lang + '.json',
		dataType: 'json',
		headers: { 'Cache-Control': 'no-cache' }
	} )
	.then( function ( data ) {
		self.messages = $.extend( {}, data, self.messages );
		if ( lang !== self.fallback ) {
			return self.loadCustomMessages( self.fallback );
		}
	} )
	.catch( function () {
		if ( lang !== self.fallback ) {
			return self.loadCustomMessages( self.fallback );
		}
	} );
};

/**
 * Format a date as UTC, in the language of the interface.
 *
 * This helper exists because the footer promises that "All dates are UTC", while the
 * built-in alternatives broke that promise in different ways: Date#toUTCString() always ends in
 * "GMT" (a different time scale than UTC, even if the difference is below a second) and uses
 * English day and month names, and Date#toLocaleString() shows the viewer's own time zone.
 * Formatting every date here keeps the label, the time zone and the language consistent.
 *
 * @param {Date|number|string} date Anything the Date constructor accepts
 * @return {string} Plain text, e.g. "Dec 3, 2024, 23:30:00 UTC" in English
 */
Localizer.prototype.formatDate = function ( date ) {
	var options = {
		timeZone: 'UTC',
		timeZoneName: 'short',
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	};
	try {
		return new Intl.DateTimeFormat( this.language, options ).format( new Date( date ) );
	} catch ( e ) {
		// A malformed language tag makes Intl throw; English is always available
		return new Intl.DateTimeFormat( this.fallback, options ).format( new Date( date ) );
	}
};

/**
 * Apply parameter substitution and evaluate PLURAL syntax within a message.
 *
 * @private
 * @param {string} msg The raw message
 * @param {...Mixed} arguments The parameters
 * @return {string} The final message
 */
Localizer.prototype.parseMsg = function ( msg ) {
	var regex = /(^|[^/])\$(\d+)(?=\D|$)/g,
	args = Array.prototype.slice.call( arguments, 1 );
	msg = msg.replace( regex, function ( el, p1, p2 ) {
		if ( args[ parseInt( p2 ) - 1 ] !== undefined ) {
			return p1 + args[ parseInt( p2 ) - 1 ];
		} else {
			return el;
		}
	} );
	// Input comes from i18n messages; every group is delimited by literal characters, so
	// matching is linear in practice.
	// eslint-disable-next-line security/detect-unsafe-regex
	regex = /\{\{PLURAL:(-?\d+(?:\.\d+)?)\|([^|]*)(?:\|([^|]*))?\}\}/g;
	msg = msg.replace( regex, function ( el, p1, p2, p3 ) {
		return parseFloat( p1 ) === 1 ? p2 : ( p3 || p2 );
	} );
	return msg;
};

/**
 * Get the name of a country in the language of the interface.
 *
 * @param {string} code ISO 3166 country code
 * @return {string} The name, or the code if the language is not supported
 */
Localizer.prototype.countryName = function ( code ) {
	try {
		return new Intl.DisplayNames( this.language, { type: 'region' } ).of( code );
	} catch ( e ) {
		return code;
	}
};

/**
 * Join items as a localized list, e.g. "A, B and C".
 *
 * @private
 * @param {string[]} array Items
 * @param {Function} msg Gets a message by key, e.g. #i18n or #i18nHtml
 * @return {string}
 */
Localizer.prototype.joinList = function ( array, msg ) {
	var comma = msg( 'comma-separator' ),
		sep = msg( 'word-separator' ),
		and = msg( 'and' );
	switch ( array.length ) {
		case 0: return '';
		case 1: return array[ 0 ];
		case 2: return array.join( sep + and + sep );
		default: return array.slice( 0, -1 ).join( comma ) + comma +
			and + sep + array[ array.length - 1 ];
	}
};

/**
 * Get an array joined with natural separators.
 *
 * @param {Array} array
 * @return {string}
 */
Localizer.prototype.listToText = function ( array ) {
	return this.joinList( array, this.i18n.bind( this ) );
};

/**
 * Get a localized percentage.
 *
 * @param {number} num Numerator
 * @param {number} outof Denominator
 * @param {number} [precision=2] Number of decimal digits to show
 * @param {Mixed} [format] If provided, used instead of num for display
 * @return {string}
 */
Localizer.prototype.percent = function ( num, outof, precision, format ) {
	if ( precision === undefined ) {
		precision = 2;
	}
	return ( format || num.toLocaleString() ) + this.i18n( 'word-separator' ) +
		this.i18n( 'parentheses',
			this.i18n( 'percent', parseFloat(
				( num / outof * 100 ).toFixed( precision ) )
			)
		);
};

/**
 * Get the name of a user group on the current project.
 *
 * @param {string} group
 * @return {string} Can be localized and/or HTML
 */
Localizer.prototype.groupColor = function ( group ) {
	var local = ( this.messages[ 'group-' + group + '-member' ] || group );
	local = util.escapeHtml( local );
	return util.groupsColors[ group ] ?
		( '<span style="background-color:' + util.groupsColors[ group ] +
			';color:white">' + local + '</span>' ) :
		local;
};

/**
 * Get a localized message for use in HTML.
 *
 * The message text is escaped, because messages can come from the inspected wiki.
 * Parameters are inserted as they are: callers must pass HTML-safe values
 * (numbers, escaped text, or HTML they built themselves).
 *
 * @param {string} msg The message key
 * @param {...Mixed} arguments The parameters
 * @return {string} HTML
 */
Localizer.prototype.i18nHtml = function ( msg ) {
	var params = Array.prototype.slice.call( arguments );
	if ( this.messages[ msg ] === undefined ) {
		return util.escapeHtml( '\u29FC' + msg + '\u29FD' );
	}
	params[ 0 ] = util.escapeHtml( this.messages[ msg ] );
	return this.parseMsg.apply( this, params );
};

/**
 * Get an array of HTML items joined with natural, escaped separators.
 *
 * @param {string[]} array HTML items
 * @return {string} HTML
 */
Localizer.prototype.listToHtml = function ( array ) {
	return this.joinList( array, this.i18nHtml.bind( this ) );
};

/**
 * Get a human-readable difference between two dates.
 *
 * @param {Date} olddate
 * @param {Date} [newdate]
 * @param {number|null} [precision]
 * @param {boolean} [ago]
 * @return {string}
 */
Localizer.prototype.dateDiff = function ( olddate, newdate, precision, ago ) {
	var labels = [
		'years',
		'months',
		'weeks',
		'days',
		'hours',
		'minutes',
		'seconds'
	],
	mult = [ 12, 4.34, 7, 24, 60, 60, 1000 ],
	diff = ( newdate || new Date() ).getTime() - olddate.getTime(),
	self = this,
	message = [];
	mult.forEach( function ( num, i ) {
		var f, fl;
		if (
			precision === undefined ||
			precision === null ||
			i <= precision ||
			message.length === 0
		) {
			f = Math.floor( mult.slice( i ).reduce( function ( a, b ) {
				return a * b;
			} ) );
			fl = Math.floor( diff / f );
			if ( fl > 0 ) {
				message.push( self.i18n( labels[ i ], fl ) );
				diff -= fl * f;
			}
		}
	} );
	if ( message.length > 0 ) {
		if ( ago ) {
			return self.i18n( 'ago', self.listToText( message ) );
		}
		return self.listToText( message );
	}
	return self.i18n( 'just-now' );
};

/* canonical day and month names to load MediaWiki translated messages */
Localizer.weekdays = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
];
Localizer.weekdaysShort = [
	'Sun',
	'Mon',
	'Tue',
	'Wed',
	'Thu',
	'Fri',
	'Sat'
];
Localizer.months = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec'
];

/**
 * Get the keys of messages that should always be loaded.
 *
 * @return {string[]} MediaWiki message keys
 */
Localizer.prototype.getEssentialMessages = function () {
	// time-related messages
	return [ 'ago', 'just-now', 'seconds',
		'minutes', 'hours', 'days', 'weeks', 'months', 'years' ]
		// miscellaneous
		.concat( [ 'and', 'comma-separator', 'colon-separator', 'word-separator', 'parentheses',
			'percent', 'nchanges', 'size-bytes', 'tags-hitcount', 'blanknamespace' ] )
		.concat( Localizer.weekdays )
		.concat( Localizer.weekdaysShort )
		.concat( Localizer.months );
};

/**
 * Apply parameter substitution and evaluate PLURAL syntax within a message.
 *
 * @param {string} msg The message key
 * @param {...Mixed} arguments The parameters
 * @return {string} The final message
 */
Localizer.prototype.i18n = function ( msg ) {
	var params = Array.prototype.slice.call( arguments );
	if ( this.messages[ msg ] === undefined ) {
		// Never throw for a missing message; it would break the loading chain
		return '\u29FC' + msg + '\u29FD';
	}
	params[ 0 ] = this.messages[ msg ];
	return this.parseMsg.apply( this, params );
};

dk.Localizer = Localizer;

} )();
