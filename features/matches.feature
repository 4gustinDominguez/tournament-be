Feature: Matches

  Scenario: Add a result to a match
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When I add the result 2-1 to the match
    Then the match should have the result 2-1

  Scenario: Prevent negative scores
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When I try to add the result -1 to 5 to the match
    Then I should receive a match error saying "Scores cannot be negative"

  Scenario: Add result to non-existent match
    Given there are no matches
    When I try to add result 1-0 to a non-existent match
    Then I should receive a match error saying "Match not found"

  Scenario: Update a match
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When I update the match between "team-a" and "team-b" to be on "2023-12-25"
    Then I should see the match between "team-a" and "team-b" on "2023-12-25"

  Scenario: Delete a match
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When I delete the match between "team-a" and "team-b"
    Then I should not see a match between "team-a" and "team-b" in tournament "cup"

  Scenario: Prevent deleting a completed match
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When the match is completed
    And I try to delete the match between "team-a" and "team-b"
    Then I should receive a match error saying "Cannot delete a match that is live or has already been played"

  Scenario: Prevent reopening a completed match
    Given a tournament "cup" exists
    And a team "team-a" exists
    And a team "team-b" exists
    And a match exists between "team-a" and "team-b" in tournament "cup"
    When the match is completed
    And I try to reopen the completed match
    Then I should receive a match error saying "Cannot reopen a completed match"

  Scenario: Public match details show registered events without acta or player account data
    Given a tournament "public-cup" exists
    And a team "public-team-a" exists
    And a team "public-team-b" exists
    And a player "Public Striker" belongs to team "public-team-a"
    And a player "Public Keeper" belongs to team "public-team-b"
    And a match exists between "public-team-a" and "public-team-b" in tournament "public-cup"
    When I add the result 1-0 to the match
    And the match is completed
    And I add a "GOAL" incident for "Public Striker" in team "public-team-a" at minute 12
    And I request public details of the match
    Then public match details should show the goal by "Public Striker" and hide private fields

  Scenario: Keep the score in sync with goal incidents
    Given a tournament "score-cup" exists
    And a team "score-team-a" exists
    And a team "score-team-b" exists
    And a player "Score Player A" belongs to team "score-team-a"
    And a player "Score Player B" belongs to team "score-team-b"
    And a match exists between "score-team-a" and "score-team-b" in tournament "score-cup"
    When I add a "GOAL" incident for "Score Player A" in team "score-team-a" at minute 10
    Then the match should have the result 1-0
    When I add a "GOAL" incident for "Score Player B" in team "score-team-b" at minute 20
    Then the match should have the result 1-1
    When I delete the last added incident
    Then the match should have the result 1-0
    When I add a "YELLOW_CARD" incident for "Score Player A" in team "score-team-a" at minute 30
    Then the match should have the result 1-0

  Scenario: Keep player statistics in sync when correcting incidents on a completed match
    Given a tournament "stats-cup" exists
    And a team "stats-team-a" exists
    And a team "stats-team-b" exists
    And a player "Stats Player A" belongs to team "stats-team-a"
    And a player "Stats Player B" belongs to team "stats-team-b"
    And a match exists between "stats-team-a" and "stats-team-b" in tournament "stats-cup"
    When the match is completed
    Then player "Stats Player A" statistics should be 1 matches, 0 goals, 0 yellow cards, and 0 red cards
    When I add a "GOAL" incident for "Stats Player A" in team "stats-team-a" at minute 10
    Then player "Stats Player A" statistics should be 1 matches, 1 goals, 0 yellow cards, and 0 red cards
    When I delete the last added incident
    Then player "Stats Player A" statistics should be 1 matches, 0 goals, 0 yellow cards, and 0 red cards
    When I add a "YELLOW_CARD" incident for "Stats Player B" in team "stats-team-b" at minute 20
    Then player "Stats Player B" statistics should be 1 matches, 0 goals, 1 yellow cards, and 0 red cards
    When I delete the last added incident
    Then player "Stats Player B" statistics should be 1 matches, 0 goals, 0 yellow cards, and 0 red cards
