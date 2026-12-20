/**
 * DEep WiKi INspector (DEWKIN)
 * Copyright (C) 2013-2026 Ricordisamoa and contributors
 *
 * https://meta.wikimedia.org/wiki/User:Ricordisamoa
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

var util;

window.charts = {};

/**
 * Comparison function for sorting arrays of timestamp-based items.
 *
 * @param {{timestamp: string}} a
 * @param {{timestamp: string}} b
 * @return {-1|0|1} -1 if a < b, 1 if a > b, 0 otherwise
 */
function compareByTimestamp( a, b ) {
	var ts1 = new Date( a.timestamp ),
		ts2 = new Date( b.timestamp );
	return ( ( ts1 < ts2 ) ? -1 : ( ( ts1 > ts2 ) ? 1 : 0 ) );
}

/**
 * Group items by edit tag.
 *
 * @template {{tags?: string[]}} T
 * @param {T[]} array Array of items
 * @return {Object<string, T[]>} Map of tag to array of items
 */
function groupByTag( array ) {
	var contr = {};
	array.forEach( function ( e ) {
		( e.tags || [] ).forEach( function ( tag ) {
			if ( contr[ tag ] ) {
				contr[ tag ].push( e );
			} else {
				contr[ tag ] = [ e ];
			}
		} );
	} );
	return contr;
}

/**
 * Group items by year & month.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {Object<string, T[]>} Map of year & month to array of items
 */
function groupByMonth( array ) {
	var firstMonth,
		contr = {},
		s = {};
	array.forEach( function ( e ) {
		var date = new Date( e.timestamp ),
			code = util.yearMonth( date );
		if ( firstMonth === undefined || code < firstMonth ) {
			firstMonth = code;
		}
		if ( contr[ code ] ) {
			contr[ code ].push( e );
		} else {
			contr[ code ] = [ e ];
		}
	} );
	util.allMonths( firstMonth ).forEach( function ( e ) {
		if ( contr[ e ] ) {
			s[ e ] = contr[ e ];
		} else {
			s[ e ] = [];
		}
	} );
	return s;
}

/**
 * Group items by programming language.
 *
 * @template {{ns: number, title: string}} T
 * @param {T[]} array Array of items with namespace number and title
 * @return {Object<string, T[]>} Map of language identifier to array of items
 */
function groupByProgrammingLanguage( array ) {
	var contr = {};
	array.forEach( function ( c ) {
		var lang, m;
		if ( c.ns === 828 ) { // Scribunto modules
			lang = 'lua';
		} else if ( [ 2, 8 ].indexOf( c.ns ) !== -1 ) {
			m = c.title.toLowerCase().match( /\.(js|css)$/ );
			if ( m !== null ) {
				lang = m[ 1 ];
			} else if ( c.ns === 2 && /\.py$/.test( c.title ) ) {
				lang = 'py';
			}
		}
		if ( lang ) {
			if ( !contr[ lang ] ) {
				contr[ lang ] = [];
			}
			contr[ lang ].push( c );
		}
	} );
	return contr;
}

/**
 * Filter items by edit summary.
 *
 * @template {{comment: string}} T
 * @param {T[]} array Array of items with comment
 * @param {string} [summary] String for exact match, undefined to match any non-empty summary
 * @return {T[]} Filtered array
 */
function filterByEditSummary( array, summary ) {
	return array.filter( function ( e ) {
		return ( summary === undefined ? e.comment !== '' : e.comment === summary );
	} );
}

/**
 * Filter items by namespace number.
 *
 * @template {{ns: number}} T
 * @param {T[]} array Array of items with namespace number
 * @param {number|number[]} ns Namespace number(s)
 * @return {T[]} Filtered array
 */
function filterByNamespace( array, ns ) {
	return array.filter( function ( e ) {
		return Array.isArray( ns ) ? ( ns.indexOf( e.ns ) !== -1 ) : ( e.ns === ns );
	} );
}

/**
 * Group items by namespace number.
 *
 * @template {{ns: number}} T
 * @param {T[]} array Array of items with namespace number
 * @param {number[]} nsNumbers Array of namespace numbers
 * @param {boolean} alsoEmpty Whether to include namespaces with no occurrences
 * @return {Object<string, T[]>} Map of namespace number to array of items
 */
function groupByNamespace( array, nsNumbers, alsoEmpty ) {
	var contr = {};
	nsNumbers.forEach( function ( ns ) {
		var f = filterByNamespace( array, ns );
		if ( f.length > 0 || alsoEmpty === true ) {
			contr[ ns ] = f;
		}
	} );
	return contr;
}

/**
 * Group items by year & month, then by namespace number.
 *
 * @template {{ns: number, timestamp: string}} T
 * @param {T[]} array Array of items with namespace number and timestamp
 * @param {number[]} nsNumbers Array of namespace numbers
 * @return {Object<string, Object<string, T[]>>} Map of year & month to map of
 *  namespace number to array of items
 */
function groupByMonthAndNamespace( array, nsNumbers ) {
	var contr = {};
	$.each( groupByMonth( array ), function ( k, v ) {
		contr[ k ] = groupByNamespace( v, nsNumbers, true );
	} );
	return contr;
}

/**
 * Get the (at most) 30 titles with the highest number of occurrences.
 *
 * @template {{title: string}} T
 * @param {T[]} array Array of items with title
 * @return {[Object<string, number>, boolean]} Map of title to occurrence count sorted by
 *  value in descending order, and whether more than 30 unique titles were found
 */
function topEdited( array ) {
	var titles, occurr, sortedKeys, overflow, sortedOccurr;
	titles = array.map( function ( e ) {
		return e.title;
	} );
	occurr = {};
	titles.forEach( function ( e ) {
		if ( occurr[ e ] ) {
			occurr[ e ] = occurr[ e ] + 1;
		} else {
			occurr[ e ] = 1;
		}
	} );
	sortedKeys = Object.keys( occurr ).sort( function ( a, b ) {
		return (
			( occurr[ a ] > occurr[ b ] ) ? -1 : ( ( occurr[ a ] < occurr[ b ] ) ? 1 : 0 )
		);
	} );
	overflow = false;
	if ( sortedKeys.length > 30 ) {
		overflow = true;
		sortedKeys = sortedKeys.slice( 0, 30 );
	}
	sortedOccurr = {};
	sortedKeys.forEach( function ( e ) {
		sortedOccurr[ e ] = occurr[ e ];
	} );
	return [ sortedOccurr, overflow ];
}

/**
 * Get data suitable for a punchcard chart.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {[number, number, number][]} Arrays in the form [day 0-6, hour 0-23, number of edits]
 */
function toPunchcard( array ) {
	var d, h,
		data = [];

	for ( d = 0; d < 7; d++ ) {
		for ( h = 0; h < 24; h++ ) {
			data.push( [ d, h, 0 ] );
		}
	}

	array.forEach( function ( e ) {
		var date = new Date( e.timestamp );

		data[ date.getUTCDay() * 24 + date.getUTCHours() ][ 2 ]++;
	} );

	return data;
}

/**
 * Compute the longest sequence of consecutive days with at least one occurrence each.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {[number, number]|[]} The start and end date of one of the longest streaks,
 *  or empty if none can be found
 */
function longestStreak( array ) {
	var best = [],
		start,
		last,
		cc = array.slice(),
		/**
		 * Whether two day timestamps are the same day or consecutive days.
		 *
		 * @param {number} d1 Earlier timestamp
		 * @param {number} d2 Later timestamp
		 * @return {boolean}
		 */
		sameOrNext = function ( d1, d2 ) {
			return d1 === d2 || ( d2 - d1 === 86400000 );
		},
		/**
		 * Remember the current run of days if it spans at least two days and is the longest so far.
		 */
		closeStreak = function () {
			if ( last > start && ( best.length === 0 || last - start > best[ 1 ] - best[ 0 ] ) ) {
				best = [ start, last ];
			}
		};
	cc.sort( compareByTimestamp );
	cc.forEach( function ( ct ) {
		var d = new Date( ct.timestamp ).setHours( 0, 0, 0, 0 );
		if ( start === undefined ) {
			start = d;
		} else if ( !sameOrNext( last, d ) ) {
			closeStreak();
			start = d;
		}
		last = d;
	} );
	if ( start !== undefined ) {
		// The last run is still going on at the last edit
		closeStreak();
	}
	return best;
}

/**
 * Interface to MediaWiki's action API.
 *
 * @class
 *
 * @param {string} url
 */
function MediaWikiApi( url ) {
	this.url = url;
	this.defaults = {
		format: 'json',
		// Anonymous CORS requests; replaces JSONP
		origin: '*'
	};
}

/**
 * Identifies this tool to Wikimedia servers, as their API etiquette asks of API clients.
 * Browsers do not let scripts set User-Agent, so the Api-User-Agent header is used instead.
 *
 * @type {string}
 */
MediaWikiApi.userAgent = 'DEWKIN/0.5.0 (https://dewkin.toolforge.org/; https://github.com/Huji/dewkin)';

/**
 * Maximum number of times a throttled request is retried.
 *
 * @type {number}
 */
MediaWikiApi.maxRetries = 5;

/**
 * Called before a throttled request is retried.
 *
 * @type {Function|null}
 * @param {number} seconds Delay before the retry
 */
MediaWikiApi.onRetry = null;

/**
 * Send a GET request to the MediaWiki API.
 *
 * Requests that are throttled (HTTP 429), temporarily unavailable (503), or that fail
 * without a readable response (status 0, e.g. a 429 sent without CORS headers) are
 * retried, honoring the Retry-After header when available and backing off otherwise.
 *
 * @param {Object} data Parameters for the request
 * @return {JQuery.Promise}
 */
MediaWikiApi.prototype.get = function ( data ) {
	var self = this,
		deferred = $.Deferred(),
		attempt = 0,
		/**
		 * Send the request, scheduling a retry if it is throttled.
		 */
		send = function () {
			$.ajax( {
				dataType: 'json',
				type: 'GET',
				url: self.url,
				headers: { 'Api-User-Agent': MediaWikiApi.userAgent },
				data: $.extend( {}, data, self.defaults )
			} ).then( function ( result ) {
				deferred.resolve( result );
			}, function ( jqXHR ) {
				var wait,
					args = arguments;
				if (
					[ 0, 429, 503 ].indexOf( jqXHR.status ) !== -1 &&
					attempt < MediaWikiApi.maxRetries
				) {
					wait = parseInt( jqXHR.getResponseHeader( 'Retry-After' ), 10 );
					if ( !( wait > 0 ) ) {
						wait = Math.pow( 2, attempt + 1 );
					}
					wait = Math.min( wait, 60 );
					attempt++;
					if ( MediaWikiApi.onRetry ) {
						MediaWikiApi.onRetry( wait );
					}
					setTimeout( send, wait * 1000 );
				} else {
					deferred.reject.apply( deferred, args );
				}
			} );
		};
	send();
	return deferred.promise();
};

/**
 * @typedef {Object} Edit
 * @property {number} revid Unique revision key
 * @property {number} ns Namespace code
 * @property {string} title Full page title
 * @property {string} timestamp ISO 8601 format
 * @property {string} comment Edit summary
 * @property {number} sizediff Size delta in bytes against the parent (or empty) revision
 * @property {string[]} tags Change tags
 */

/**
 * @typedef {Object} BaseUserInfo
 * @property {string|null|undefined} registration Timestamp in ISO 8601 format
 * @property {number|undefined} editcount Total edits as counted by MediaWiki
 */

/**
 * @typedef {Object} BlockInfo
 * @property {number} blockid ID of the block
 * @property {string} blockedby Name of the user who placed/changed the block
 * @property {string} blockreason Reason provided for the block
 * @property {string} blockexpiry Expiration time of the block (may be infinite)
 */

/**
 * @typedef {BaseUserInfo & (BlockInfo | {})} UserInfo
 */

/**
 * Helper class for getting data from the MediaWiki API.
 *
 * @class
 *
 * @param {Object} config Configuration options
 * @param {MediaWikiApi} [config.localApi] Interface to the API of the site the
 *  inspector should run on
 * @param {MediaWikiApi} config.globalApi Interface to the API of the site exposing the site matrix
 */
function DataGetter( config ) {
	this.localApi = config.localApi;
	this.globalApi = config.globalApi;
}

/**
 * @typedef {Object} User
 * @property {number} userid
 * @property {string} name
 */

/**
 * @typedef {Object} GlobalUser
 * @property {string} id
 * @property {string} name
 */

DataGetter.prototype = {

	/**
	 * Fetch local accounts with editcount > 0 whose names begin with the given prefix.
	 *
	 * Names are selected in ascending order. Up to eight items will be returned.
	 *
	 * @param {string} prefix
	 * @return {JQuery.Promise<User[]>}
	 */
	allUsers: function ( prefix ) {
		return this.localApi.get( {
			action: 'query',
			formatversion: '2',
			list: 'allusers',
			auwitheditsonly: 1,
			auprefix: prefix,
			aulimit: 8
		} )
		.then( function ( data ) {
			return data.query.allusers;
		} );
	},

	/**
	 * Fetch global accounts whose names begin with the given prefix.
	 *
	 * Names are selected in ascending order. Up to eight items will be returned.
	 *
	 * @param {string} prefix
	 * @return {JQuery.Promise<GlobalUser[]>}
	 */
	globalAllUsers: function ( prefix ) {
		return this.globalApi.get( {
			action: 'query',
			formatversion: '2',
			list: 'globalallusers',
			aguprefix: prefix,
			agulimit: 8
		} )
		.then( function ( data ) {
			return data.query.globalallusers;
		} );
	},

	/**
	 * Fetch the project database names and their URLs from the site matrix.
	 *
	 * @return {JQuery.Promise<Object<string,string>>} Map of database names to site URLs
	 */
	siteMatrix: function () {
		return this.globalApi.get( {
			action: 'sitematrix',
			formatversion: '2',
			smsiteprop: 'dbname|url',
			smlangprop: 'site'
		} )
		.then( function ( data ) {
			var dbNames = {};
			$.each( data.sitematrix, function () {
				( this.site || ( Array.isArray( this ) ? this : [] ) ).forEach( function ( site ) {
					if (
						site.dbname &&
						site.url &&
						!site.private &&
						!site.fishbowl
					) {
						dbNames[ site.dbname ] = site.url;
					}
				} );
			} );
			return dbNames;
		} );
	},

	/**
	 * Fetch the namespaces of the inspected wiki, without the 'Special' namespace.
	 *
	 * @return {JQuery.Promise<Object>} Map of namespace IDs to namespace information
	 */
	namespaces: function () {
		return this.localApi.get( {
			action: 'query',
			formatversion: '2',
			meta: 'siteinfo',
			siprop: 'namespaces'
		} )
		.then( function ( b ) {
			var ns = b.query.namespaces;
			delete ns[ '-1' ];
			return ns;
		} );
	},

	/**
	 * Fetch the names of all files uploaded by the user.
	 *
	 * @return {JQuery.Promise<string[]>}
	 */
	uploads: function () {
		var self = this,
		uploads = [],
		/**
		 * Fetch one batch of uploads and the following ones until none are left.
		 *
		 * @param {Object} [continuation] Continuation parameters from the previous response
		 * @return {JQuery.Promise<string[]>} All uploaded file names
		 */
		getUploadsRecursive = function ( continuation ) {
			var params = {
				action: 'query',
				formatversion: '2',
				list: 'allimages',
				aiprop: '',
				aisort: 'timestamp',
				aiuser: self.user,
				ailimit: 'max'
			};
			if ( continuation !== undefined ) {
				$.extend( params, continuation );
			}
			return self.localApi.get( params ).then( function ( data ) {
				uploads = uploads.concat( data.query.allimages.map( function ( e ) {
					return e.name.replace( /_/g, ' ' );
				} ) );
				if ( data.continue ) {
					return getUploadsRecursive( data.continue );
				} else {
					return uploads;
				}
			} );
		};
		return getUploadsRecursive();
	},

	/**
	 * Fetch registration timestamp, edit count, block info and all contributions.
	 *
	 * @param {Function} [onProgress] Called after each batch with the number of contributions
	 *  loaded so far and the user's total edit count (may be undefined)
	 * @return {JQuery.Promise<{contribs: Edit[], info: UserInfo}>}
	 */
	contribs: function ( onProgress ) {
		var info,
		self = this,
		contribs = [],
		/**
		 * Fetch one batch of contributions and the following ones until none are left.
		 *
		 * @param {Object} [continuation] Continuation parameters from the previous response
		 * @return {JQuery.Promise<{contribs: Edit[], info: UserInfo}>}
		 */
		getContribsRecursive = function ( continuation ) {
			var params = {
				action: 'query',
				formatversion: '2',
				list: 'usercontribs',
				ucuser: self.user,
				ucprop: 'title|timestamp|comment|tags|ids|sizediff',
				uclimit: 'max'
			};
			if ( continuation !== undefined ) {
				$.extend( params, continuation );
			} else {
				params.list += '|users';
				params.ususers = self.user;
				params.usprop = 'registration|editcount|blockinfo';
			}
			return self.localApi.get( params ).then( function ( data ) {
				contribs = contribs.concat( data.query.usercontribs );
				if ( data.query.users ) {
					info = data.query.users[ 0 ];
				}
				if ( onProgress ) {
					onProgress( contribs.length, info && info.editcount );
				}
				if ( data.continue ) {
					return getContribsRecursive( data.continue );
				} else {
					return { contribs: contribs, info: info };
				}
			} );
		};
		return getContribsRecursive();
	},

	/**
	 * Fetch interface messages from the wiki.
	 *
	 * User group messages (group-*-member) often contain magic words such as
	 * {{GENDER:$1|administrator}}, so they are expanded by the API for the inspected user.
	 * Other messages take their parameters client-side and are fetched unparsed.
	 *
	 * @param {string} lang
	 * @param {string[]} msgs Message keys
	 * @return {JQuery.Promise<Object>}
	 */
	messages: function ( lang, msgs ) {
		var getMessagesRecursive,
			self = this,
			messages = {},
			/**
			 * Whether a message is a user group name.
			 *
			 * @param {string} msg Message key
			 * @return {boolean}
			 */
			isGroup = function ( msg ) {
				return /^group-.+-member$/.test( msg );
			},
			batches = [];

		/**
		 * Split message keys into batches of 50, to be fetched in separate requests.
		 *
		 * @param {string[]} list Message keys
		 * @param {Object} extra Additional API parameters for these batches
		 */
		function addBatches( list, extra ) {
			list = list.slice(); // clone
			while ( list.length > 0 ) {
				batches.push( { msgs: list.splice( 0, 50 ), extra: extra } );
			}
		}
		addBatches( msgs.filter( function ( msg ) {
			return !isGroup( msg );
		} ), {} );
		addBatches( msgs.filter( isGroup ), { amenableparser: 1, amargs: self.user } );

		/**
		 * Fetch the next batch of messages and the following ones until none are left.
		 *
		 * @return {JQuery.Promise<Object>|Object} Map of message keys to message text
		 */
		getMessagesRecursive = function () {
			var batch = batches.shift();
			if ( !batch ) {
				return messages;
			}
			return self.localApi.get( $.extend( {
				action: 'query',
				formatversion: '2',
				meta: 'allmessages',
				amlang: lang,
				ammessages: batch.msgs.join( '|' )
			}, batch.extra ) )
			.then( function ( data ) {
				( data.query.allmessages || [] ).forEach( function ( v ) {
					messages[ v.name ] = v.content;
				} );
				return getMessagesRecursive();
			} );
		};

		return getMessagesRecursive();
	},

	/**
	 * @return {JQuery.Promise<RightsLogEvent[]>}
	 */
	rightsLog: function () {
		return this.localApi.get( {
			action: 'query',
			formatversion: '2',
			list: 'logevents',
			letype: 'rights',
			letitle: 'User:' + this.user,
			ledir: 'newer',
			lelimit: 'max'
		} )
		.then( function ( data ) {
			return data.query.logevents.filter( function ( el ) {
				// hack for old log entries
				return (
					el.params !== undefined &&
					el.params.oldgroups !== undefined &&
					el.params.newgroups !== undefined
				);
			} );
		} );
	},

	/**
	 * Fetch coordinates for the pages the user edited.
	 *
	 * @param {Edit[]} contribs
	 * @param {Function} [onProgress] Called after each batch with the number of titles
	 *  processed so far and the total number of titles
	 * @return {JQuery.Promise<Object[]>} Markers, most edited first
	 */
	geoData: function ( contribs, onProgress ) {
		var geodata, titles, totalTitles, getGeodataRecursive,
			occurr = {},
			self = this;
		contribs.forEach( function ( val ) {
			if ( occurr[ val.title ] ) {
				if ( occurr[ val.title ].revid ) {
					occurr[ val.title ] = {
						count: 2,
						sizediff: occurr[ val.title ].sizediff + val.sizediff
					};
				} else {
					occurr[ val.title ].count += 1;
					occurr[ val.title ].sizediff += val.sizediff;
				}
			} else {
				occurr[ val.title ] = val;
			}
		} );
		geodata = [];
		titles = Object.keys( occurr );
		totalTitles = titles.length;
		if ( titles.length === 0 ) {
			// Don't waste an AJAX request
			return $.Deferred().resolve( [] ).promise();
		}
		/**
		 * Fetch the coordinates for the next batch of titles and the following ones.
		 *
		 * @return {JQuery.Promise<Object[]>} Pages with coordinates
		 */
		getGeodataRecursive = function () {
			// Prevent queries from exceeding the title count limit as well
			// as the URL length limit for Wikimedia servers
			var cut, len,
				maxLength = 8070;
			for ( cut = 0, len = 0; cut < titles.length && cut < 50; cut++ ) {
				len += encodeURIComponent( titles[ cut ] ).length;
				if ( len === maxLength ) {
					// include titles up to current one
					cut++;
					break;
				}
				if ( len > maxLength ) {
					// include titles up to previous one
					break;
				}
				len += 3; // separator: %7C
			}
			return self.localApi.get( {
				action: 'query',
				formatversion: '2',
				prop: 'coordinates',
				titles: titles.splice( 0, cut ).join( '|' )
			} )
			.then( function ( data ) {
				geodata = geodata.concat( data.query.pages );
				if ( onProgress ) {
					onProgress( totalTitles - titles.length, totalTitles );
				}
				if ( titles.length > 0 ) {
					return getGeodataRecursive();
				} else {
					return geodata;
				}
			} );
		};
		return getGeodataRecursive().then( function ( coords ) {
			var coordinates, edits, numedits, marker,
				markers = [];
			coords.forEach( function ( page ) {
				if ( page.coordinates ) {
					coordinates = page.coordinates;
					if ( coordinates.length === 1 ) {
						coordinates = coordinates[ 0 ];
						edits = occurr[ page.title ];
						numedits = ( edits.count || 1 );
						marker = {
							coords: coordinates,
							title: page.title,
							sizediff: edits.sizediff,
							numedits: numedits
						};
						if ( edits.revid ) {
							$.extend( marker, { revid: edits.revid } );
						}
						markers.push( marker );
					}
				}
			} );
			markers.sort( function ( a, b ) {
				return b.numedits - a.numedits;
			} );
			return markers;
		} );
	}

};

util = {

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

/**
 * Class to handle localization.
 *
 * @class
 *
 * @param {string} language Language code of the UI
 * @param {DataGetter} dataGetter To use the allmessages API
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
	self.months = Localizer.months.map( function ( el ) {
		return self.messages[ el ];
	} );
	self.weekdays = Localizer.weekdays.map( function ( el ) {
		return self.messages[ el ];
	} );
	self.weekdaysShort = Localizer.weekdaysShort.map( function ( el ) {
		return self.messages[ el ];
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
 * Get an array joined with natural separators.
 *
 * @param {Array} array
 * @return {string}
 */
Localizer.prototype.listToText = function ( array ) {
	var comma = this.i18n( 'comma-separator' ),
		sep = this.i18n( 'word-separator' ),
		and = this.i18n( 'and' );
	switch ( array.length ) {
		case 0: return '';
		case 1: return array[ 0 ];
		case 2: return array.join( sep + and + sep );
		default: return array.slice( 0, -1 ).join( comma ) + comma +
			and + sep + array[ array.length - 1 ];
	}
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
	var comma = this.i18nHtml( 'comma-separator' ),
		sep = this.i18nHtml( 'word-separator' ),
		and = this.i18nHtml( 'and' );
	switch ( array.length ) {
		case 0: return '';
		case 1: return array[ 0 ];
		case 2: return array.join( sep + and + sep );
		default: return array.slice( 0, -1 ).join( comma ) + comma +
			and + sep + array[ array.length - 1 ];
	}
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
	return [ 'ago', 'just-now', 'seconds', 'duration-seconds',
		'minutes', 'hours', 'days', 'weeks', 'months', 'years' ]
		// miscellaneous
		.concat( [ 'and', 'comma-separator', 'colon-separator', 'word-separator', 'parentheses',
			'percent', 'nchanges', 'size-bytes', 'tags-hitcount' ] )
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

/**
 * Main class for the inspector.
 *
 * @class
 *
 * @param {Object} config Configuration options
 * @param {string} config.globalApiUrl Address of the api.php endpoint exposing the sitematrix
 * @param {string} config.userLanguage Language code to get interface messages for
 * @param {JQuery} config.$form Form element to start the inspector
 * @param {JQuery} config.$user Input field for the inspected user's name
 * @param {JQuery} config.$project Input field for the wiki ID
 * @param {JQuery} config.$init Submit button triggering the inspector
 * @param {JQuery} config.$general Container for general information
 * @param {JQuery} config.$topEdited Container for the '(top) edited in namespace' list
 * @param {JQuery} config.$editSummary Element of the 'edit summary' tab
 * @param {JQuery} config.$tagsTable Table element for edit tags
 */
function Inspector( config ) {
	this.dataGetter = new DataGetter( {
		globalApi: new MediaWikiApi( config.globalApiUrl )
	} );
	this.localizer = new Localizer( config.userLanguage, this.dataGetter );
	this.$form = config.$form;
	this.$user = config.$user;
	this.$project = config.$project;
	this.$init = config.$init;
	this.$general = config.$general;
	this.$topEdited = config.$topEdited;
	this.$editSummary = config.$editSummary;
	this.$tagsTable = config.$tagsTable;
}

/**
 * Shorthand for this.localizer.i18n().
 *
 * @private
 * @return {string}
 */
Inspector.prototype.i18n = function () {
	return this.localizer.i18n.apply( this.localizer, arguments );
};

/**
 * Shortcut to get a localized message for use in HTML.
 *
 * @see Localizer#i18nHtml
 * @return {string} HTML
 */
Inspector.prototype.i18nHtml = function () {
	return this.localizer.i18nHtml.apply( this.localizer, arguments );
};

/**
 * Get a 'span' or 'strong' HTML element for a given sizediff.
 *
 * @param {number} sizediff
 * @return {string} HTML
 */
Inspector.prototype.sizediffIndicator = function ( sizediff ) {
	var className,
		sizedifftag = Math.abs( sizediff ) > 500 ? 'strong' : 'span';
	if ( sizediff === 0 ) {
		className = 'mw-plusminus-null';
	} else if ( sizediff > 0 ) {
		className = 'mw-plusminus-pos';
	} else {
		className = 'mw-plusminus-neg';
	}
	return '<' + sizedifftag + ' class="' + className + '">' +
		( sizediff > 0 ? '+' : '' ) + this.i18nHtml( 'size-bytes', sizediff ) +
		'</' + sizedifftag + '>';
};

/**
 * Try to get a user name and a project ID from the current location.
 *
 * @private
 */
Inspector.prototype.tryPermalink = function () {
	var path, inspData;
	path = window.location.pathname.split( '/' );
	if ( path.length === 2 ) {
		inspData = decodeURIComponent( path[ 1 ] ).split( '@' );
		if ( inspData.length === 2 ) {
			this.$user.val( inspData[ 0 ] );
			this.$project.val( inspData[ 1 ] );
			this.$form.submit();
		}
	}
};

/**
 * Suggest values for the user and project input fields, using their datalists.
 *
 * User names are looked up after a short pause in typing, and only from the second
 * character on, to avoid sending an API request for every keystroke.
 *
 * @private
 */
Inspector.prototype.registerSuggestions = function () {
	var timer,
		self = this,
		latest = 0,
		$userList = $( '#' + self.$user.attr( 'list' ) ),
		$projectList = $( '#' + self.$project.attr( 'list' ) ),
		/**
		 * Replace the options of a datalist.
		 *
		 * @param {JQuery} $list
		 * @param {string[]} values
		 */
		fill = function ( $list, values ) {
			$list.empty().append( values.map( function ( value ) {
				return $( '<option>' ).val( value );
			} ) );
		};

	fill( $projectList, Object.keys( self.sites ).sort() );

	self.$user.on( 'input', function () {
		var query = self.$user.val().trim();
		clearTimeout( timer );
		if ( query.length < 2 ) {
			fill( $userList, [] );
			return;
		}
		timer = setTimeout( function () {
			var func,
				request = ++latest,
				dbName = self.$project.val().trim();
			if ( dbName !== '' && self.sites[ dbName ] ) {
				self.dataGetter.localApi = new MediaWikiApi( self.sites[ dbName ] + '/w/api.php' );
				func = 'allUsers';
			} else {
				func = 'globalAllUsers';
			}
			self.dataGetter[ func ]( query ).done( function ( users ) {
				// Ignore responses that arrive after a newer request was sent
				if ( request === latest ) {
					fill( $userList, users.map( function ( user ) {
						return user.name;
					} ) );
				}
			} );
		}, 300 );
	} );
};

/**
 * Handle the 'submit' event on the form.
 *
 * @private
 * @param {JQuery.Event} event Submit event
 */
Inspector.prototype.onSubmit = function ( event ) {
	var project;
	event.preventDefault();
	this.project = project = this.$project.val();
	this.wikipath = this.sites[ project ] + '/wiki/';
	this.dataGetter.localApi = new MediaWikiApi( this.sites[ project ] + '/w/api.php' );
	this.dataGetter.user = this.user = this.$user.val().replace( /_/g, ' ' );

	// 'Permalink'
	if ( window.history.pushState && window.location.pathname === '/' ) {
		window.history.pushState(
			{},
			'',
			'/' + this.user.replace( / /g, '_' ) + '@' + project
		);
	}

	// The i18n messages are not loaded yet at this point
	this.$form.find( 'input' ).prop( 'disabled', true );
	this.$init.prop( 'disabled', true ).find( 'span' ).text( 'Loading...' );

	this.realStart();
};

/**
 * Get the localized name of a namespace, falling back to 'ns-' and its number.
 *
 * @private
 * @param {number} number The namespace id
 * @return {string} The namespace name
 */
Inspector.prototype.namespaceName = function ( number ) {
	return this.namespaces[ number ] ?
		this.namespaces[ number ].name.replace( /^(Talk)?$/, 'Article $1' ).trim() :
		( 'ns-' + number );
};

/**
 * Generate the pie chart of edits by namespace.
 *
 * @private
 */
Inspector.prototype.generateNamespacesChart = function () {
	var inspector, contribsByNamespace, nsIdsSortedByNumberOfEdits,
		nsChartData, nsChart;

	inspector = this;
	contribsByNamespace = groupByNamespace( inspector.contribs, inspector.nsNumbers, true );
	nsIdsSortedByNumberOfEdits = Object.keys( contribsByNamespace ).sort( function ( a, b ) {
		return contribsByNamespace[ b ].length - contribsByNamespace[ a ].length;
	} );
	nsChartData = nsIdsSortedByNumberOfEdits.filter( function ( ns ) {
		// only namespaces with contributions
		return contribsByNamespace[ ns ].length > 0;
	} )
	.map( function ( ns ) {
		var nsName = inspector.namespaceName( ns );
		return {
			id: ns,
			name: nsName,
			value: contribsByNamespace[ ns ].length,
			label: nsName + inspector.i18n( 'colon-separator' ) +
				inspector.localizer.percent(
					contribsByNamespace[ ns ].length,
					inspector.contribs.length
				),
			color: util.colorFromNamespace( ns )
		};
	} );
	nsChart = window.charts.pie( '#ns-chart', 20, 20, 600, 400, 150, nsChartData );
	nsChart.paths
	.on( 'click', function ( d ) {
		var te,
			self = d3.select( this );
		if ( self.classed( 'selected' ) ) {
			self
				.interrupt()
				.classed( 'selected', false )
				.attr( 'd', nsChart.arcOver );
			inspector.$topEdited.hide( 'fast' );
			nsChart.svg.attr( 'width', 600 );
		} else {
			nsChart.svg.attr( 'width', 340 );
			nsChart.g.selectAll( 'path' )
				.interrupt()
				.filter( function () {
					return this !== self;
				} )
				.classed( 'selected', false )
				.attr( 'd', nsChart.arc );
			self
				.classed( 'selected', true )
				.attr( 'd', nsChart.arcOver );
			te = topEdited( filterByNamespace( inspector.contribs, parseInt( d.data.id ) ) );
			inspector.$topEdited
			.empty()
			.append(
				$( '<h2>' )
				.text(
					inspector.i18n(
						te[ 1 ] ? 'top edited in ns' : 'edited in ns',
						Object.keys( te[ 0 ] ).length,
						d.data.name
					)
				)
			)
			.append(
				$( '<ul>' ).append(
					$.map( te[ 0 ], function ( v, k ) {
						return $( '<a>' )
							.text( k )
							.attr( 'href', inspector.wikipath + k )
							.appendTo( '<li>' + v + ' - </li>' )
							.parent();
					} )
				)
			).show( 'fast' );
		}
	} );
};

/**
 * Generate the pie chart of edits by programming language.
 *
 * @private
 */
Inspector.prototype.generateProgrammingLanguagesChart = function () {
	var langs, sortedLangExts, codeChartData,
		self = this;

	langs = groupByProgrammingLanguage( self.contribs );
	sortedLangExts = Object.keys( langs ).sort( function ( a, b ) {
		return langs[ b ].length - langs[ a ].length;
	} );
	codeChartData = sortedLangExts.map( function ( ext ) {
		var langName = util.programmingLanguages[ ext ][ 0 ];
		return {
			id: ext,
			name: langName,
			value: langs[ ext ].length,
			label: langName + self.i18n( 'colon-separator' ) +
				self.localizer.percent( langs[ ext ].length, self.contribs.length ),
			color: '#' + util.programmingLanguages[ ext ][ 1 ]
		};
	} );
	window.charts.pie( '#code-chart', 20, 20, 520, 400, 150, codeChartData );
};

/**
 * For performance and technical reasons, the map is generated on demand.
 *
 * @private
 */
Inspector.prototype.registerMapTab = function () {
	var self = this;

	$( 'li>a[href="#map"]' )
	.one( 'shown.bs.tab', function () {
		$( '#map' ).append( 'Loading geodata...' );
		self.lastPercent = undefined;
		self.dataGetter.geoData(
			filterByNamespace( self.contribs, [ 0, 6 ] ),
			function ( loaded, total ) {
				self.showProgress( 'loading geodata', loaded, total, 100 );
			}
		)
		.fail( function () {
			self.setStatus( self.i18n( 'load failed' ), false );
		} )
		.done( function ( geodata ) {
			var maxEdits, scale, map;
			self.setStatus( '', false );
			if ( geodata.length > 0 ) {
				$( '#map' ).empty()
				.append( $( '<p>' ).text( self.i18n( 'map desc' ) ) )
				.append( $( '<div>' ).attr( 'id', 'map-container' ).css( 'height', '400px' ) );

				maxEdits = geodata[ 0 ].numedits;
				scale = d3.scale.sqrt()
					.domain( [ 0, maxEdits ] )
					.range( [ 0, 20 ] );
				map = L.map( 'map-container' ).setView( [ 0, 0 ], 2 );
				new L.TileLayer(
					'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
					{
						minZoom: 2,
						maxZoom: 18,
						attribution: 'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
					}
				)
				.addTo( map );
				geodata.forEach( function ( marker ) {
					var edits,
						sizediff = self.sizediffIndicator( marker.sizediff ),
						markerRadius = scale( marker.numedits );
					if ( marker.revid ) {
						edits = '<a href="' + util.escapeHtml( self.wikipath ) + '?diff=' + parseInt( marker.revid ) + '">' +
							self.i18nHtml( 'nchanges', '1' ) +
							'</a>';
					} else {
						edits = self.i18nHtml( 'nchanges', marker.numedits );
					}
					L.marker( marker.coords, {
						icon: L.icon( {
							iconUrl: 'https://commons.wikimedia.org/wiki/Special:Filepath/Location_dot_' +
								util.markerColors[
									Math.floor( Math.random() * util.markerColors.length )
								] +
								'.svg',
							iconSize: [ markerRadius, markerRadius ]
						} )
					} )
					.addTo( map )
					.bindPopup(
						'<strong><a href="' + util.escapeHtml( self.wikipath + encodeURIComponent( marker.title ) ) + '">' +
						util.escapeHtml( marker.title ) +
						'</a></strong><br>' +
						self.i18nHtml( 'bytes with nchanges', sizediff, edits )
					);
				} );
			} else {
				$( '#map' ).empty().text( self.i18n( 'no geodata' ) );
			}
		} );
	} );
};

/**
 * Generate the months chart.
 *
 * @private
 */
Inspector.prototype.generateMonthsChart = function () {
	var contribsByMonthAndNamespace, nsIdsSortedByNumericValue,
		nsNames, nsColors, nsData;

	contribsByMonthAndNamespace = groupByMonthAndNamespace( this.contribs, this.nsNumbers );
	nsIdsSortedByNumericValue = Object.keys( this.namespaces ).sort( function ( a, b ) {
		return Number( a ) - Number( b );
	} );
	nsNames = nsIdsSortedByNumericValue.map( this.namespaceName.bind( this ) );
	nsColors = nsIdsSortedByNumericValue.map( util.colorFromNamespace.bind( util ) );
	nsData = [];
	$.each( contribsByMonthAndNamespace, function ( month, byNs ) {
		var p = [ month, [] ];
		$.each( byNs, function ( ns, c ) {
			p[ 1 ][ nsIdsSortedByNumericValue.indexOf( ns ) ] = c.length;
		} );
		nsData.push( p );
	} );
	window.charts.months( nsData, nsNames, nsColors );
};

/**
 * Show general information such as first edit, longest streak, etc.
 *
 * @private
 */
Inspector.prototype.showGeneral = function () {
	var firstContribDate, latestContribDate, registrationDate, ls;

	if ( 'blockid' in this.userInfo ) {
		this.$general.append(
			'<strong>Currently blocked by ' + util.escapeHtml( this.userInfo.blockedby ) +
			' with an expiry time of ' + util.escapeHtml( this.userInfo.blockexpiry ) +
			' because "<i>' + util.escapeHtml( this.userInfo.blockreason ) + '</i>"<br>'
		);
	}

	firstContribDate = new Date( this.contribs[ 0 ].timestamp );
	latestContribDate = new Date( this.contribs[ this.contribs.length - 1 ].timestamp );

	if ( this.userInfo.registration !== undefined && this.userInfo.registration !== null ) {
		registrationDate = new Date( this.userInfo.registration );

		this.$general.append(
			$( '<a>' )
			.attr( 'href', this.wikipath + 'Special:Log/newusers?user=' + encodeURIComponent( this.user ) )
			.text( this.i18n( 'registration date' ) ),
			document.createTextNode(
				this.i18n( 'colon-separator' ) +
				registrationDate.toUTCString() +
				this.i18n( 'word-separator' ) +
				this.i18n( 'parentheses',
					this.localizer.dateDiff( registrationDate, new Date(), 4, true )
				)
			),
			'<br>'
		);
	}

	this.$general
	.append(
		'<a href="' + util.escapeHtml( this.wikipath ) + '?diff=' + parseInt( this.contribs[ 0 ].revid ) + '">' +
		this.i18nHtml( 'first edit' ) +
		'</a>' +
		this.i18nHtml( 'colon-separator' ) + util.escapeHtml( firstContribDate.toUTCString() ) +
		this.i18nHtml( 'word-separator' ) +
		this.i18nHtml( 'parentheses',
			util.escapeHtml( this.localizer.dateDiff( firstContribDate, new Date(), 4, true ) )
		) +
		'<br>'
	)
	.append(
		'<a href="' + util.escapeHtml( this.wikipath ) + '?diff=' + parseInt( this.contribs[ this.contribs.length - 1 ].revid ) + '">' +
		this.i18nHtml( 'most recent edit' ) +
		'</a>' +
		this.i18nHtml( 'colon-separator' ) + util.escapeHtml( latestContribDate.toUTCString() ) +
		this.i18nHtml( 'word-separator' ) +
		this.i18nHtml( 'parentheses',
			util.escapeHtml( this.localizer.dateDiff( latestContribDate, new Date(), 5, true ) )
		) +
		'<br>'
	)
	.append( 'Live edits: ' + this.contribs.length.toLocaleString() + '<br>' );

	if ( this.userInfo.editcount !== undefined ) {
		this.$general.append(
			'Deleted edits: ' + ( this.userInfo.editcount - this.contribs.length ).toLocaleString(),
			'<br>',
			'<b>Total edits (including deleted): ' + this.userInfo.editcount.toLocaleString() + '</b>',
			'<br>'
		);
	}

	this.$general
	.append(
		'<a href="' + util.escapeHtml( this.wikipath + 'Special:Log/upload?user=' + encodeURIComponent( this.user ) ) + '">' +
		this.i18nHtml( 'uploads link' ) +
		'</a>' +
		this.i18nHtml( 'colon-separator' ) + util.escapeHtml( this.uploads.length.toLocaleString() ) + '<br>'
	);

	ls = longestStreak( this.contribs );

	if ( ls.length === 2 ) {
		this.$general.append(
			this.i18nHtml( 'longest streak' ) + this.i18nHtml( 'colon-separator' ) +
			util.escapeHtml( ls.map( function ( d ) {
				return new Date( d ).toUTCString();
			} ).join( ' - ' ) ) +
			this.i18nHtml( 'word-separator' ) +
			this.i18nHtml( 'parentheses',
				this.i18nHtml( 'days',
					( new Date( ls[ 1 ] ).getTime() - new Date( ls[ 0 ] ).getTime() ) / 86400000 + 1
				)
			) +
			'<br>'
		);
	}

	this.$general
	.append(
		this.i18nHtml( 'executed in',
			this.i18nHtml( 'duration-seconds',
				Math.floor( ( Date.now() - this.startDate.getTime() ) / 10 ) / 100
			)
		)
	);
};

/**
 * @typedef {Object} RightsLogEvent
 * @property {number} logid
 * @property {{oldgroups: string[], newgroups: string[]}} params
 * @property {string} timestamp
 */

/**
 * Get a <li> element from a user groups change.
 *
 * @private
 * @param {RightsLogEvent} logevt The log event with params
 * @return {JQuery} The list item
 */
Inspector.prototype.mapRights = function ( logevt ) {
	var oldGroups = logevt.params.oldgroups,
		newGroups = logevt.params.newgroups,
		addedGroups = newGroups.filter( function ( el ) {
			return el !== '' && oldGroups.indexOf( el ) === -1;
		} ),
		removedGroups = oldGroups.filter( function ( el ) {
			return el !== '' && newGroups.indexOf( el ) === -1;
		} ),
		msg = [];
	if ( addedGroups.length > 0 ) {
		msg.push( 'became ' + this.localizer.listToHtml( addedGroups.map(
			this.localizer.groupColor.bind( this.localizer )
		) ) );
	}
	if ( removedGroups.length > 0 ) {
		msg.push( 'removed ' + this.localizer.listToHtml( removedGroups.map(
			this.localizer.groupColor.bind( this.localizer )
		) ) );
	}
	return $( '<li>' ).html(
		// Permalink requires commit 1b294bd3c538c874156d9f924200cbf659789dfb in MediaWiki core
		'<a href="' + util.escapeHtml( this.wikipath ) + 'Special:Redirect/logid/' + parseInt( logevt.logid ) + '">' +
		util.escapeHtml( new Date( logevt.timestamp ).toLocaleString() ) +
		'</a>' + this.i18nHtml( 'colon-separator' ) + this.localizer.listToHtml( msg )
	);
};

/**
 * Get an <h3> or a <ul> element for the rights tab.
 *
 * @private
 * @param {RightsLogEvent[]} rights Log events
 * @return {JQuery}
 */
Inspector.prototype.getRights = function ( rights ) {
	if ( rights.length === 0 ) {
		return $( '<h3>' ).text( this.i18n( 'no log entries' ) );
	}

	return $( '<ul>' )
		.append( rights.map( this.mapRights.bind( this ) ) );
};

/**
 * Show information about rights changes to the inspected user's account.
 *
 * @private
 * @param {RightsLogEvent[]} rights Log events
 */
Inspector.prototype.showRights = function ( rights ) {
	$( '#rights' ).append( this.getRights( rights ) );

	$( '<span>' )
	.addClass( 'badge rounded-pill text-bg-secondary' )
	.text( rights.length )
	.appendTo( 'li>a[href="#rights"]' );
};

/**
 * Get a <tr> element for the tags table.
 *
 * @private
 * @param {Object} tagsData Contributions grouped by tag
 * @param {string} tag The name of the tag
 * @return {JQuery} Table row
 */
Inspector.prototype.mapTag = function ( tagsData, tag ) {
	return $( '<tr>' )
		.append(
			$( '<td>' ).text( tag ),
			$( '<td>' ).text( this.localizer.percent(
				tagsData[ tag ].length,
				this.contribs.length
			) )
		);
};

/**
 * Generate the tag table.
 *
 * @private
 */
Inspector.prototype.showTags = function () {
	var tagsData = groupByTag( this.contribs ),
	sortedTagNames = Object.keys( tagsData ).sort( function ( a, b ) {
		return tagsData[ b ].length - tagsData[ a ].length;
	} );

	this.$tagsTable.find( 'tbody' )
	.append( sortedTagNames.map( this.mapTag.bind( this, tagsData ) ) );
};

/**
 * Get information about the use of edit summary by the inspected user.
 *
 * @private
 */
Inspector.prototype.showEditSummary = function () {
	this.$editSummary
	.append(
		$( '<p>' )
		.text(
			this.i18n(
				'edit summary percent',
				this.localizer.percent(
					filterByEditSummary( this.contribs ).length,
					this.contribs.length
				)
			)
		)
	);
};

/**
 * Start the inspection.
 *
 * @private
 */
Inspector.prototype.realStart = function () {
	var self = this;
	self.startDate = new Date();
	/**
	 * Tell the user the server is busy and when the request will be retried.
	 *
	 * @param {number} seconds Delay before the retry
	 */
	MediaWikiApi.onRetry = function ( seconds ) {
		self.lastPercent = undefined;
		self.setStatus( self.i18n( 'rate limited', seconds ), true );
	};
	self.dataGetter.namespaces().done( function ( namespaces ) {
		var toLoadMsgs;
		self.namespaces = namespaces;
		self.nsNumbers = $.map( self.namespaces, function ( e ) {
			return e.id;
		} );
		toLoadMsgs = self.localizer.getEssentialMessages();
		self.dataGetter.rightsLog().done( function ( rights ) {
			rights.forEach( function ( logevt ) {
				var oldGroups = logevt.params.oldgroups,
					newGroups = logevt.params.newgroups;
				oldGroups.concat( newGroups ).forEach( function ( group ) {
					var msg = 'group-' + group + '-member';
					if ( toLoadMsgs.indexOf( msg ) === -1 ) {
						toLoadMsgs.push( msg );
					}
				} );
			} );
			self.localizer.loadMessages( toLoadMsgs ).done( function () {
				$( '[data-msg]' ).each( function () {
					$( this ).text( self.localizer.messages[ this.dataset.msg ] );
				} );
				self.showRights( rights );
				// The i18n messages are only guaranteed to be loaded at this point
				self.setStatus( self.i18n( 'loading' ), true );
				self.dataGetter.contribs( self.onContribsProgress.bind( self ) )
				.fail( function () {
					self.setStatus( self.i18n( 'load failed' ), false );
				} )
				.done( function ( userData ) {
					self.setStatus( '', false );
					self.contribs = userData.contribs;
					self.contribs.sort( compareByTimestamp );
					self.userInfo = userData.info;

					self.showResults();
					self.generateNamespacesChart();

					/* Tags table */
					self.showTags();

					/* Programming languages chart */
					self.generateProgrammingLanguagesChart();

					/* GitHub-like Punchcard */
					window.charts.punchcard(
						toPunchcard( self.contribs ),
						self.localizer.weekdays,
						function ( n ) {
							return self.i18n( 'nedits bold', n );
						}
					);
					self.registerMapTab();
					self.generateMonthsChart();
					self.dataGetter.uploads().done( function ( uploads ) {
						self.uploads = uploads;
						self.showGeneral();
					} );
					self.showEditSummary();
				} );
			} );
		} );
	} );
};

/**
 * Switch from the landing form to the results.
 *
 * @private
 */
Inspector.prototype.showResults = function () {
	$( '#app-header' ).removeClass( 'landing' );
	$( '#landing' ).remove();
	$( '#subject' )
		.empty()
		.append(
			$( '<a>' )
				.attr( 'href', this.wikipath + 'User:' + encodeURIComponent( this.user ) )
				.text( this.user ),
			$( '<span>' ).addClass( 'text-body-secondary' ).text( ' @ ' + this.project )
		)
		.prop( 'hidden', false );
	$( '#results' ).prop( 'hidden', false );
};

/**
 * Show a message in the status bar, optionally with a Cancel button.
 *
 * @param {string} text Plain text; empty to clear
 * @param {boolean} cancellable Whether to show the Cancel button
 */
Inspector.prototype.setStatus = function ( text, cancellable ) {
	var $cancel = $( '#cancel-load' );
	$( '#status-text' ).text( text );
	if ( cancellable ) {
		$cancel.text( this.i18n( 'cancel' ) ).prop( 'hidden', false );
	} else {
		$cancel.prop( 'hidden', true );
	}
};

/**
 * Show progress in the status bar, in steps of 5%.
 *
 * The status is only updated when it would change; onRetry resets lastPercent so that the
 * progress message replaces a "server is busy" message once requests succeed again.
 *
 * @private
 * @param {string} msg Message key; $1 is the percentage
 * @param {number} loaded Items fetched so far
 * @param {number|undefined} total Total number of items, if known
 * @param {number} cap Highest percentage to report before loading finishes
 */
Inspector.prototype.showProgress = function ( msg, loaded, total, cap ) {
	var percent = total ? Math.min( cap, Math.floor( loaded * 100 / total / 5 ) * 5 ) : null;
	if ( percent !== this.lastPercent ) {
		this.lastPercent = percent;
		this.setStatus(
			percent === null ? this.i18n( 'loading' ) : this.i18n( msg, percent ),
			true
		);
	}
};

/**
 * Report progress while contributions are being fetched.
 *
 * The edit count includes deleted edits, which are not returned by the API, so
 * progress is capped at 95% until loading actually finishes.
 *
 * @private
 * @param {number} loaded Contributions fetched so far
 * @param {number|undefined} total Total edit count of the user
 */
Inspector.prototype.onContribsProgress = function ( loaded, total ) {
	this.showProgress( 'loading contribs', loaded, total, 95 );
};

/**
 * Called once the site matrix has loaded.
 *
 * @private
 * @param {Object} sites Map of project IDs to URLs
 */
Inspector.prototype.onSiteMatrix = function ( sites ) {
	this.sites = sites;
	this.registerSuggestions();
	this.$form.on( 'submit', this.onSubmit.bind( this ) );
	// Reloading the base page aborts all pending requests
	$( '#cancel-load' ).on( 'click', function () {
		window.location.assign( './' );
	} );
	this.tryPermalink();
};

/**
 * Actually initialize the inspector.
 */
Inspector.prototype.start = function () {
	this.dataGetter.siteMatrix().done( this.onSiteMatrix.bind( this ) );
};

$( document ).ready( function () {
	new Inspector( {
		globalApiUrl: 'https://meta.wikimedia.org/w/api.php',
		userLanguage: navigator.language,
		$form: $( '#form' ),
		$user: $( '#u' ),
		$project: $( '#p' ),
		$init: $( '#init' ),
		$general: $( '#general' ),
		$topEdited: $( '#top-edited' ),
		$editSummary: $( '#edit-summary' ),
		$tagsTable: $( '#tags-table' )
	} )
	.start();
} );

/* global module */
// Expose internals to the unit tests when loaded by Node; has no effect in browsers
if ( typeof module !== 'undefined' && module.exports ) {
	module.exports = {
		compareByTimestamp: compareByTimestamp,
		groupByTag: groupByTag,
		groupByMonth: groupByMonth,
		groupByProgrammingLanguage: groupByProgrammingLanguage,
		filterByEditSummary: filterByEditSummary,
		filterByNamespace: filterByNamespace,
		groupByNamespace: groupByNamespace,
		groupByMonthAndNamespace: groupByMonthAndNamespace,
		topEdited: topEdited,
		toPunchcard: toPunchcard,
		longestStreak: longestStreak,
		MediaWikiApi: MediaWikiApi,
		Localizer: Localizer,
		util: util
	};
}

} )();
