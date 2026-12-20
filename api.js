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

/**
 * @typedef {Object} RightsLogEvent
 * @property {number} logid
 * @property {{oldgroups: string[], newgroups: string[]}} params
 * @property {string} timestamp
 */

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
 * Failed requests, including those answered with an API error, are rejected.
 *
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
				// The API reports most errors with HTTP 200 and an "error" object
				if ( result && result.error ) {
					deferred.reject( result.error );
				} else {
					deferred.resolve( result );
				}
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
	 * Fetch all the rights changes of the user, following continuation.
	 *
	 * @return {JQuery.Promise<RightsLogEvent[]>}
	 */
	rightsLog: function () {
		var self = this,
			events = [],
			/**
			 * Fetch one batch of log events and the following ones until none are left.
			 *
			 * @param {Object} [continuation] Continuation parameters from the previous response
			 * @return {JQuery.Promise<RightsLogEvent[]>}
			 */
			getRightsRecursive = function ( continuation ) {
				return self.localApi.get( $.extend( {
					action: 'query',
					formatversion: '2',
					list: 'logevents',
					letype: 'rights',
					letitle: 'User:' + self.user,
					ledir: 'newer',
					lelimit: 'max'
				}, continuation ) )
				.then( function ( data ) {
					events = events.concat( data.query.logevents.filter( function ( el ) {
						// hack for old log entries
						return (
							el.params !== undefined &&
							el.params.oldgroups !== undefined &&
							el.params.newgroups !== undefined
						);
					} ) );
					return data.continue ? getRightsRecursive( data.continue ) : events;
				} );
			};
		return getRightsRecursive();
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

dk.MediaWikiApi = MediaWikiApi;
dk.DataGetter = DataGetter;

} )();
