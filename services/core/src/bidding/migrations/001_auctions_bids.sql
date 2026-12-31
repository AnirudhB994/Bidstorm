-- Up Migration
CREATE TABLE auctions (
  id text PRIMARY KEY,
  seller_id uuid NOT NULL,
  start_price integer NOT NULL CHECK (start_price > 0),
  min_increment integer NOT NULL CHECK (min_increment > 0),
  current_price integer,
  highest_bidder_id uuid,
  highest_bidder_name text,
  bid_count integer NOT NULL DEFAULT 0,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'closed'))
);
CREATE INDEX auctions_due ON auctions (ends_at) WHERE status = 'live';

CREATE TABLE bids (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auction_id text NOT NULL REFERENCES auctions (id),
  bidder_id uuid NOT NULL,
  bidder_name text NOT NULL,
  amount integer NOT NULL,
  idempotency_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bidder_id, idempotency_key)
);
CREATE INDEX bids_by_auction ON bids (auction_id, id DESC);

-- Down Migration
DROP TABLE bids;
DROP TABLE auctions;
